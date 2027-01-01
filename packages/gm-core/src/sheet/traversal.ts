import type { Size } from "@d20/srd"
import type { WorldState } from "../story/world-state"
import { hasFled, isAway, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { floorInPlay } from "./floor-areas"
import {
  type EncounterHazards,
  type HazardRuntimeState,
  lockStatusOf,
  propStateOf,
  secretStatusOf,
} from "./hazards-state"
import type { EncounterFloor } from "./placement"
import { areEnemies, makesWay, type Sided } from "./sides"
import {
  between,
  between2D,
  FEET_PER_METRE,
  type Drop,
  type Floor,
  type Point,
  type Solid,
  type Standing,
  sizeOf,
} from "./space"
import {
  type EncounterTraversalRule,
  encounterTraversalRuleSchema,
  type TraversalAnimation,
  type TraversalCostSpec,
  type TraversalDynamicState,
  type TraversalKind,
  type TraversalLink,
  type TraversalMethod,
  TRAVERSAL_SIZES,
} from "./traversal-types"
import { worldObjectsInEncounter, type WorldObjectsState } from "./world-objects"

export * from "./traversal-types"

const SAME_ENDPOINT_TOLERANCE_FT = 2.0

function defaultAnimationFor(kind: TraversalKind, method?: TraversalMethod): TraversalAnimation {
  if (method === "jump") return "jump"
  if (method === "drop") return "drop"
  if (method === "swim") return "swim"
  if (method === "crawl") return "crawl"
  if (method === "squeeze") return "squeeze"
  if (method === "fly") return "fly"
  if (method === "vault") return "vault"
  if (method === "climb") return "climb"
  switch (kind) {
    case "door":
    case "gate":
    case "secret":
      return "door"
    case "window":
    case "ladder":
    case "rope":
    case "furniture":
      return "climb"
    case "railing":
    case "barricade":
      return "vault"
    case "crawlspace":
      return "crawl"
    case "gap":
      return "jump"
    case "ledge":
      return "drop"
    case "water-edge":
      return "swim"
    default:
      return "walk"
  }
}

function defaultMethodsFor(kind: TraversalKind): TraversalMethod[] {
  switch (kind) {
    case "door":
    case "gate":
    case "secret":
    case "stairs":
    case "ramp":
      return ["walk"]
    case "window":
      return ["climb", "vault", "squeeze"]
    case "railing":
    case "barricade":
    case "furniture":
      return ["climb", "vault"]
    case "ladder":
    case "rope":
      return ["climb"]
    case "crawlspace":
      return ["crawl", "squeeze"]
    case "ledge":
      return ["drop", "climb", "jump"]
    case "gap":
      return ["jump", "fly"]
    case "water-edge":
      return ["swim", "climb", "jump"]
    case "improvised":
      return ["walk", "climb"]
  }
}

function defaultCostFor(kind: TraversalKind): TraversalCostSpec {
  switch (kind) {
    case "door":
    case "gate":
    case "secret":
    case "stairs":
    case "ramp":
      return { kind: "distance" }
    case "window":
    case "railing":
    case "barricade":
    case "ladder":
    case "rope":
    case "furniture":
      return { kind: "climb" }
    case "crawlspace":
      return { kind: "crawl" }
    case "gap":
      return { kind: "jump" }
    case "water-edge":
      return { kind: "swim" }
    case "ledge":
      return { kind: "distance" }
    case "improvised":
      return { kind: "difficult" }
  }
}

/** Whether two links connect the same pair of points (in either direction). */
function sameLinkEndpoints(aFrom: Point, aTo: Point, bFrom: Point, bTo: Point): boolean {
  const sameDir = between(aFrom, bFrom) <= SAME_ENDPOINT_TOLERANCE_FT && between(aTo, bTo) <= SAME_ENDPOINT_TOLERANCE_FT
  const flipDir = between(aFrom, bTo) <= SAME_ENDPOINT_TOLERANCE_FT && between(aTo, bFrom) <= SAME_ENDPOINT_TOLERANCE_FT
  return sameDir || flipDir
}

/**
 * Unify all traversable connections on a `Floor` into a single normalized `TraversalLink[]`:
 * - Explicit `floor.links` come first (retaining their ids, semantics, and rules).
 * - Legacy `floor.doors` pairs not already covered by an explicit link become `"door"` links (`door-1`, `door-2`, ...).
 * - Legacy `floor.connectors` (stairs, ladder, ramp) not already covered by an explicit link become links with their ids.
 */
export function normalizeFloorLinks(floor: Pick<Floor, "doors" | "connectors" | "links">): TraversalLink[] {
  const out: TraversalLink[] = (floor.links ?? []).map((link) => ({
    ...link,
    // Whoever can climb in at a window can jump in at it (./leap).
    ...(link.kind === "window" && !link.methods.includes("jump") && link.methods.some((method) => method === "climb" || method === "vault") ? { methods: [...link.methods, "jump" as const] } : {}),
    bidirectional: link.bidirectional ?? true,
    animation: link.animation ?? defaultAnimationFor(link.kind, link.methods[0]),
  }))

  let doorIndex = 0
  for (const [inside, outside] of floor.doors) {
    doorIndex += 1
    if (out.some((existing) => (existing.kind === "door" || existing.kind === "gate" || existing.kind === "secret") && sameLinkEndpoints(existing.from, existing.to, inside, outside))) {
      continue
    }
    out.push({
      id: `door-${doorIndex}`,
      label: floor.doors.length === 1 ? "doorway" : `doorway ${doorIndex}`,
      kind: "door",
      from: inside,
      to: outside,
      bidirectional: true,
      methods: ["walk", "open"],
      cost: { kind: "distance" },
      state: "open",
      animation: "door",
      source: "geometry",
    })
  }

  for (const conn of floor.connectors ?? []) {
    if (out.some((existing) => existing.id === conn.id || sameLinkEndpoints(existing.from, existing.to, conn.from, conn.to))) {
      continue
    }
    const kind: TraversalKind = conn.kind === "ladder" ? "ladder" : conn.kind === "ramp" ? "ramp" : "stairs"
    out.push({
      id: conn.id,
      label: conn.id.replace(/[-_]+/g, " "),
      kind,
      from: conn.from,
      to: conn.to,
      bidirectional: true,
      methods: defaultMethodsFor(kind),
      cost: defaultCostFor(kind),
      state: "open",
      animation: defaultAnimationFor(kind),
      source: "geometry",
    })
  }

  return out
}

export type EffectiveFloorContext = {
  encounterId?: string
  encounter?: EncounterHazards & { traversal?: readonly EncounterTraversalRule[]; waterRecovery?: true; shoveOver?: string }
  characters?: readonly (Standing & { id?: string; spellEffects?: readonly import("./turn-effect").SpellEffect[] })[]
  hazards?: Partial<HazardRuntimeState>
  worldObjects?: WorldObjectsState
  worldState?: Partial<Pick<WorldState, "flags">>
  nowSeconds?: number
}

function resolveRulePoint(
  spec: EncounterTraversalRule["from"],
  floor: Pick<EncounterFloor, "places"> | Floor
): Point | undefined {
  if (!spec) return undefined
  if (typeof spec === "string") {
    const places = "places" in floor ? floor.places : []
    return places.find((p) => p.id === spec)?.at
  }
  return {
    x: spec.x * FEET_PER_METRE,
    y: spec.z * FEET_PER_METRE,
    ...(spec.y !== undefined && spec.y !== 0 ? { z: spec.y * FEET_PER_METRE } : {}),
  }
}

function applyRuleOverride(link: TraversalLink, rule: EncounterTraversalRule): TraversalLink {
  const next: TraversalLink = {
    ...link,
    ...(rule.label ? { label: rule.label } : {}),
    ...(rule.kind ? { kind: rule.kind } : {}),
    ...(rule.bidirectional !== undefined ? { bidirectional: rule.bidirectional } : {}),
    ...(rule.height !== undefined ? { height: rule.height } : {}),
    ...(rule.width !== undefined ? { width: rule.width } : {}),
    ...(rule.depth !== undefined ? { depth: rule.depth } : {}),
    ...(rule.clearance !== undefined ? { clearance: rule.clearance } : {}),
    ...(rule.maxSize ? { maxSize: rule.maxSize } : {}),
    ...(rule.methods ? { methods: [...rule.methods] } : {}),
    ...(rule.cost ? { cost: rule.cost } : {}),
    ...(rule.actionCost ? { actionCost: rule.actionCost } : {}),
    ...(rule.requiresAbility ? { requiresAbility: [...rule.requiresAbility] } : {}),
    ...(rule.requiresItem ? { requiresItem: rule.requiresItem } : {}),
    ...(rule.onFail ? { onFail: rule.onFail } : {}),
    ...(rule.state ? { state: rule.state } : {}),
    ...(rule.lockId ? { lockId: rule.lockId } : {}),
    ...(rule.propId ? { propId: rule.propId } : {}),
    ...(rule.secretId ? { secretId: rule.secretId } : {}),
    ...(rule.flag ? { flag: rule.flag } : {}),
    ...(rule.absentWhenFlag ? { absentWhenFlag: rule.absentWhenFlag } : {}),
    ...(rule.guardBlockable !== undefined ? { guardBlockable: rule.guardBlockable } : {}),
    ...(rule.cover ? { cover: rule.cover } : {}),
    ...(rule.blocksSightWhenClosed !== undefined ? { blocksSightWhenClosed: rule.blocksSightWhenClosed } : {}),
    ...(rule.shoveThrough ? { shoveThrough: rule.shoveThrough } : {}),
    ...(rule.animation ? { animation: rule.animation } : {}),
    ...(rule.note ? { note: rule.note } : {}),
    source: "authored",
  }
  if (rule.check === null) {
    delete next.check
  } else if (rule.check) {
    next.check = rule.check
  }
  return next
}

function projectLinkDynamicState(link: TraversalLink, ctx: EffectiveFloorContext): TraversalLink {
  let state: TraversalDynamicState = link.state
  const flags = ctx.worldState?.flags ?? {}
  const encounterId = ctx.encounterId ?? ""

  if (link.absentWhenFlag && flags[link.absentWhenFlag]) {
    return { ...link, state: "removed" }
  }
  if (link.flag) {
    if (flags[link.flag]) {
      if (state === "hidden" || state === "closed" || state === "locked" || state === "barred" || state === "blocked") {
        state = "open"
      }
    } else if (link.kind === "secret" && state === "open") {
      state = "hidden"
    }
  }
  if (link.secretId && encounterId) {
    const secretSt = secretStatusOf(ctx.hazards, encounterId, link.secretId)
    if (secretSt === "hidden") {
      state = "hidden"
    } else if (state === "hidden") {
      state = link.lockId ? "locked" : "open"
    }
  }
  if (link.lockId && encounterId) {
    const lockSt = lockStatusOf(ctx.hazards, encounterId, link.lockId)
    if (lockSt === "locked" && state !== "hidden") {
      state = "locked"
    } else if ((lockSt === "unlocked" || lockSt === "broken") && (state === "locked" || state === "barred")) {
      state = lockSt === "broken" ? "broken" : "open"
    }
  }
  if (link.propId && encounterId && state !== "hidden") {
    const propDef = ctx.encounter?.props?.find((p) => p.id === link.propId)
    if (propDef) {
      const st = propStateOf(ctx.hazards, encounterId, propDef)
      if (st.destroyed) state = "broken"
      else if (st.locked) state = "locked"
      else if (st.open) state = "open"
      else if (propDef.kind === "door" && !st.open) state = "closed"
    }
  }
  // Arcane Lock world objects lock any nearby door/gate/window/secret link unless suppressed.
  if (ctx.worldObjects && encounterId && (state === "open" || state === "closed")) {
    const now = ctx.nowSeconds ?? 0
    const mid: Point = { x: (link.from.x + link.to.x) / 2, y: (link.from.y + link.to.y) / 2, z: ((link.from.z ?? 0) + (link.to.z ?? 0)) / 2 }
    for (const obj of worldObjectsInEncounter(ctx.worldObjects, encounterId)) {
      if (obj.kind !== "lock" || !obj.arcaneLock) continue
      const suppressed = obj.arcaneLock.suppressedUntil !== undefined && now < obj.arcaneLock.suppressedUntil
      if (suppressed) continue
      if (obj.at && between2D(obj.at, mid) <= 5) {
        state = "locked"
        break
      }
    }
  }
  return state === link.state ? link : { ...link, state }
}

/**
 * Project a static `Floor` / `EncounterFloor` into the live `effectiveFloor` for this turn:
 * 1. Applies active spell walls via `floorInPlay`.
 * 2. Normalizes static `links` + legacy `doors` + legacy `connectors` into unified `links`.
 * 3. Applies encounter-authored `traversal` overrides & encounter-specific links.
 * 4. Projects dynamic state from `hazards` (`locks`, `props`, `secrets`), `worldState` flags, and `worldObjects`
 *    (Arcane Lock, Passwall, and GM-adjudicated `kind: "traversal"` world objects persisted across turns & reloads).
 * 5. Keeps `doors` synchronized with open door links and adds solid blockers for closed/locked/barred links that block passage.
 */
export function effectiveFloor<F extends Floor>(floor: F, ctx: EffectiveFloorContext = {}): F {
  const withWalls = ctx.characters?.length ? floorInPlay(floor, ctx.characters) : floor
  let links = normalizeFloorLinks(withWalls)

  // Apply encounter-authored traversal rules (overrides or new links).
  const rules = ctx.encounter?.traversal ?? []
  for (const rule of rules) {
    if (rule.linkId) {
      const idx = links.findIndex((l) => l.id === rule.linkId)
      if (idx >= 0) {
        links = links.map((l, i) => (i === idx ? applyRuleOverride(l, rule) : l))
        continue
      }
    }
    if (rule.matchKind) {
      let matched = false
      links = links.map((l) => {
        if (l.kind !== rule.matchKind) return l
        matched = true
        return applyRuleOverride(l, rule)
      })
      if (matched) continue
    }
    // Otherwise create a new authored link if endpoints are provided.
    const from = resolveRulePoint(rule.from, withWalls)
    const to = resolveRulePoint(rule.to, withWalls)
    if (from && to && rule.id && rule.kind) {
      const created: TraversalLink = {
        id: rule.id,
        label: rule.label ?? rule.id.replace(/[-_]+/g, " "),
        kind: rule.kind,
        from,
        to,
        bidirectional: rule.bidirectional ?? true,
        ...(rule.height !== undefined ? { height: rule.height } : {}),
        ...(rule.width !== undefined ? { width: rule.width } : {}),
        ...(rule.depth !== undefined ? { depth: rule.depth } : {}),
        ...(rule.clearance !== undefined ? { clearance: rule.clearance } : {}),
        ...(rule.maxSize ? { maxSize: rule.maxSize } : {}),
        methods: rule.methods ? [...rule.methods] : defaultMethodsFor(rule.kind),
        cost: rule.cost ?? defaultCostFor(rule.kind),
        ...(rule.actionCost ? { actionCost: rule.actionCost } : {}),
        ...(rule.requiresAbility ? { requiresAbility: [...rule.requiresAbility] } : {}),
        ...(rule.requiresItem ? { requiresItem: rule.requiresItem } : {}),
        ...(rule.check ? { check: rule.check } : {}),
        ...(rule.onFail ? { onFail: rule.onFail } : {}),
        state: rule.state ?? (rule.secretId ? "hidden" : rule.lockId ? "locked" : "open"),
        ...(rule.lockId ? { lockId: rule.lockId } : {}),
        ...(rule.propId ? { propId: rule.propId } : {}),
        ...(rule.secretId ? { secretId: rule.secretId } : {}),
        ...(rule.flag ? { flag: rule.flag } : {}),
        ...(rule.absentWhenFlag ? { absentWhenFlag: rule.absentWhenFlag } : {}),
        ...(rule.guardBlockable !== undefined ? { guardBlockable: rule.guardBlockable } : {}),
        ...(rule.cover ? { cover: rule.cover } : {}),
        ...(rule.blocksSightWhenClosed !== undefined ? { blocksSightWhenClosed: rule.blocksSightWhenClosed } : {}),
        ...(rule.shoveThrough ? { shoveThrough: rule.shoveThrough } : {}),
        animation: rule.animation ?? defaultAnimationFor(rule.kind, rule.methods?.[0]),
        source: "authored",
        ...(rule.note ? { note: rule.note } : {}),
      }
      const existingIdx = links.findIndex((l) => l.id === created.id)
      if (existingIdx >= 0) links = links.map((l, i) => (i === existingIdx ? created : l))
      else links = [...links, created]
    }
  }

  // Merge dynamic worldObjects of kind "traversal" (GM-adjudicated improvised bridges, ropes, broken openings, Passwall, barred doors).
  if (ctx.worldObjects && ctx.encounterId) {
    for (const obj of worldObjectsInEncounter(ctx.worldObjects, ctx.encounterId)) {
      if (obj.kind !== "traversal" || !obj.traversal) continue
      const dyn = obj.traversal
      const idx = links.findIndex((l) => l.id === dyn.id)
      if (idx >= 0) links = links.map((l, i) => (i === idx ? { ...l, ...dyn } : l))
      else links = [...links, dyn]
    }
  }

  // Project dynamic lock/prop/secret/flag/Arcane Lock state onto every link.
  links = links.map((link) => projectLinkDynamicState(link, ctx))

  // Add solids for closed/locked/barred doors or gates that currently seal a doorway gap (so straight-line walk cannot clip through a locked door).
  const extraSolids: Solid[] = []
  for (const link of links) {
    if ((link.kind === "door" || link.kind === "gate") && (link.state === "locked" || link.state === "barred" || link.state === "blocked")) {
      const midX = (link.from.x + link.to.x) / 2
      const midY = (link.from.y + link.to.y) / 2
      const dx = link.to.x - link.from.x
      const dy = link.to.y - link.from.y
      const turn = Math.atan2(-dy, dx)
      const halfWidth = (link.width ?? 4) / 2
      extraSolids.push({
        id: `seal:${link.id}`,
        kind: "rect",
        x: midX,
        y: midY,
        halfWidth: 0.35,
        halfDepth: halfWidth,
        turn,
      })
    }
  }

  // Sync `doors` list so legacy callers only see open passable doors/gates.
  const openDoors: (readonly [Point, Point])[] = links
    .filter((l) => (l.kind === "door" || l.kind === "gate" || l.kind === "secret") && (l.state === "open" || l.state === "broken"))
    .map((l) => [l.from, l.to] as const)

  const drops: Drop[] | undefined = withWalls.drops?.length ? [...withWalls.drops] : undefined

  return {
    ...withWalls,
    solids: extraSolids.length ? [...withWalls.solids, ...extraSolids] : withWalls.solids,
    doors: openDoors,
    links,
    ...(drops ? { drops } : {}),
    ...(ctx.encounter?.waterRecovery ? { waterRecovery: true as const } : {}),
    ...(ctx.encounter?.shoveOver ? { shoveOver: ctx.encounter.shoveOver } : {}),
  }
}

/** Whether a `TraversalLink` is visible to a player (never leaks `hidden` or `removed` links). */
export function isLinkVisibleToPlayer(link: TraversalLink): boolean {
  return link.state !== "hidden" && link.state !== "removed"
}

/**
 * The ways across a floor that players may know of, and the encounter's rules on them, for a page: no secret passage,
 * nor any rule that would tell of one. The page puts the two together with the game's state, as the engine does
 * (`effectiveFloor`).
 */
export function playersWays(floor: Floor, authored: readonly unknown[] = []): { links: TraversalLink[]; rules: EncounterTraversalRule[] } {
  const rules = authored.flatMap((rule) => encounterTraversalRuleSchema.safeParse(rule).data ?? [])
  const secret = new Set(effectiveFloor(floor, { encounter: { traversal: rules } }).links?.flatMap((link) => (isLinkVisibleToPlayer(link) ? [] : [link.id])))
  return { links: visibleTraversalLinks(floor).filter((link) => !secret.has(link.id)), rules: rules.filter((rule) => !rule.secretId && rule.state !== "hidden") }
}

/** Return all links visible to players (hiding secret passages and removed ropes/bridges). */
export function visibleTraversalLinks(floor: Pick<Floor, "doors" | "connectors" | "links">): TraversalLink[] {
  return normalizeFloorLinks(floor).filter(isLinkVisibleToPlayer)
}

/**
 * Evaluate SRD 5.2.1 size clearance against a `TraversalLink`'s `maxSize`:
 * - `"fits"`: creature is `<= maxSize` (or no `maxSize` specified).
 * - `"squeeze"`: creature is exactly one size larger than `maxSize` (+1 ft extra per ft, Disadvantage on attacks/DEX saves, Advantage against).
 * - `"too-large"`: creature is 2+ sizes larger than `maxSize` and physically cannot pass without changing size.
 */
export function linkSizeFit(moverSize: Size, maxSize: Size | undefined): "fits" | "squeeze" | "too-large" {
  if (!maxSize) return "fits"
  const moverRank = TRAVERSAL_SIZES.indexOf(moverSize)
  const maxRank = TRAVERSAL_SIZES.indexOf(maxSize)
  if (moverRank <= maxRank) return "fits"
  if (moverRank === maxRank + 1) return "squeeze"
  return "too-large"
}

export type GuardBlocker = Standing &
  Sided & {
    id: string
    name?: string
    dead?: true
    fled?: true
    hitPoints?: number
    healthPercent?: number
    conditions?: readonly { id: string; source?: string; spell?: string }[]
  }

/**
 * Returns the enemy currently barring a `guardBlockable` link (standing within 3.5 ft of its midpoint or endpoints),
 * if any. Applies even against Halfling Nimbleness when the encounter/link marks `guardBlockable: true` (e.g., Silas
 * barring the main cabin doorway on Battle on the Boat). One who makes way for the mover (./sides) bars nothing.
 */
export function linkGuardBlocker(
  link: TraversalLink,
  mover: Sided & { id?: string },
  others: readonly GuardBlocker[]
): GuardBlocker | undefined {
  if (!link.guardBlockable) return undefined
  const mid: Point = {
    x: (link.from.x + link.to.x) / 2,
    y: (link.from.y + link.to.y) / 2,
    ...(link.from.z || link.to.z ? { z: ((link.from.z ?? 0) + (link.to.z ?? 0)) / 2 } : {}),
  }
  const threshold = Math.max(3.5, (link.width ?? 4) / 2 + 1.5)
  return others.find((other) => {
    if (!other.position || other.id === mover.id || isDead(other) || hasFled(other) || isAway(other) || isDown(other) || isIncapacitated(other)) {
      return false
    }
    if (!areEnemies(other, mover) || makesWay(other, mover)) return false
    return between(other.position, mid) <= threshold || between(other.position, link.from) <= 2.5 || between(other.position, link.to) <= 2.5
  })
}

/**
 * Human-readable status of why a link cannot be crossed right now (or undefined if traversable).
 * Note: `"closed"` links can still be traversed if `"open"` is in `methods` or `actionCost !== "action"`,
 * whereas `"locked"`, `"barred"`, `"blocked"`, `"hidden"`, and `"removed"` cannot be walked through directly.
 */
export function linkUnavailableReason(
  link: TraversalLink,
  mover: Standing & Sided & { id?: string; name?: string },
  others: readonly GuardBlocker[],
  options: {
    hasItem?: (itemId: string) => boolean
    hasAbility?: (ability: "climb-speed" | "swim-speed" | "fly" | "teleport") => boolean
  } = {}
): string | undefined {
  if (link.state === "removed") return `${link.label} is no longer there.`
  if (link.state === "hidden") return `No passage is visible there.`
  if (link.state === "locked") return `${link.label} is locked.`
  if (link.state === "barred") return `${link.label} is barred shut.`
  if (link.state === "blocked") return `${link.label} is blocked.`
  if (link.state === "closed" && !link.methods.includes("open") && link.kind === "window") {
    return `${link.label} is closed.`
  }
  const fit = linkSizeFit(sizeOf(mover), link.maxSize)
  if (fit === "too-large") {
    return `${mover.name ?? "The character"} (${sizeOf(mover)}) is too large to fit through ${link.label} (max ${link.maxSize}).`
  }
  if (link.requiresAbility?.length && options.hasAbility) {
    const ok = link.requiresAbility.some((ab) => options.hasAbility!(ab))
    if (!ok) {
      return `${link.label} requires ${link.requiresAbility.join(" or ")}.`
    }
  }
  if (link.requiresItem && options.hasItem && !options.hasItem(link.requiresItem)) {
    return `${link.label} requires ${link.requiresItem}.`
  }
  const guard = linkGuardBlocker(link, mover, others)
  if (guard) {
    return `${guard.name ?? guard.id} is barring ${link.label} — you must shove them aside or clear them first.`
  }
  return undefined
}

/** Concise prompt lines summarizing visible traversal links on the floor (never includes hidden links). */
export function traversalPromptLines(floor: Pick<Floor, "doors" | "connectors" | "links">): string[] {
  const visible = visibleTraversalLinks(floor)
  if (!visible.length) return []
  return visible.map((link) => {
    const costWord =
      link.cost.kind === "all-movement"
        ? "uses all movement"
        : link.cost.kind === "half-movement"
          ? "costs half Speed"
          : link.cost.kind === "flat"
            ? `costs ${link.cost.feet} ft`
            : link.cost.kind === "climb"
              ? "climb cost"
              : link.cost.kind === "swim"
                ? "swim cost"
                : link.cost.kind === "crawl"
                  ? "crawl/squeeze cost"
                  : link.cost.kind === "jump"
                    ? "jump"
                    : link.cost.kind === "difficult"
                      ? "difficult terrain"
                      : "normal movement"
    const checkWord = link.check ? `, DC ${link.check.dc} ${link.check.skill}` : ", no check"
    const sizeWord = link.maxSize ? `, fits up to ${link.maxSize}` : ""
    const coverWord = link.cover && link.cover !== "none" ? `, ${link.cover} cover` : ""
    const guardWord = link.guardBlockable ? ", can be barred by a creature in the opening" : ""
    const noteWord = link.note ? ` — ${link.note}` : ""
    return `- [${link.id}] ${link.label} (${link.kind}, ${link.state}; methods: ${link.methods.join("/")}; ${costWord}${checkWord}${sizeWord}${coverWord}${guardWord})${noteWord}`
  })
}
