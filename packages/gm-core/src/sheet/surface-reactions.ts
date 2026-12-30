import type { DamageTypeId } from "@d20/srd"
import { hasFled, isDead, isDown } from "../utils/turn-actors"
import { damageTaken, defensesOf, rollDamage } from "./attack"
import { withCondition } from "./conditions"
import { afterHarm, type DeathRules, withDamage } from "./death"
import { extinguish, ignite, isBurning } from "./environmental-hazards"
import { areaShape, floorAreas } from "./floor-areas"
import type { ConditionChange, Harm } from "./harm"
import {
  type HazardRuntimeState,
  normalizeHazardState,
  type SurfaceKind,
  type SurfaceRegion,
  type SurfaceShape,
  type SurfaceSource,
} from "./hazards-state"
import {
  between2D,
  type Floor,
  heightAt,
  inSolid,
  inWater,
  type Point,
  type Rough,
  type SetHazard,
  type Solid,
  spanThrough,
  type Water,
} from "./space"
import { type Castee, rollSave, type SaveRoll } from "./spells"
import { consumeOilBonus } from "./throwing"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * Unified Set Hazards & Reactive Surfaces Engine (pure, deterministic, Convex ES2021-safe).
 *
 * Models ground surfaces (`water`, `grease`, `oil`, `web`, `fire`, `ice`, `steam`, `acid`, `rubble`)
 * originating from:
 * - Static 3D set hazards (`Floor.hazards`: hearths, braziers, frost-slick floors, rubble/wreckage)
 * - Active spell floor areas (`Grease`, `Web`, `Wall of Fire`, `Flaming Sphere`, `Sleet Storm`, `Fog Cloud`, etc.)
 * - Destructible props (smashed oil/water/acid barrels, toppled braziers, detonated powder kegs)
 * - Thrown flasks / torches and secondary elemental reactions
 *
 * Elemental reactions run through a cycle-guarded deterministic queue (`MAX_REACTION_DEPTH`, per-surface
 * reaction keys, and per-creature hit dedup) so chain reactions always terminate cleanly:
 * - Fire + Grease / Oil / Web -> ignites entire connected flammable network into timed `fire`
 * - Cold + Water -> freezes water into walkable slippery `ice` (DEX save vs Prone)
 * - Fire + Ice -> melts `ice` back to `water` (and emits brief `steam` obscurement if intense)
 * - Lightning + Water -> conducts lightning arc across the entire connected water body
 * - Water / Cold + Fire -> douses non-permanent `fire` into brief obscuring `steam`
 */

export type ReactionElement = "fire" | "cold" | "lightning" | "water" | "acid"

export type SurfaceActor = Castee & {
  position?: Point
  turnEffects?: readonly TurnEffect[]
  spellEffects?: readonly SpellEffect[]
  temporaryHitPoints?: number
  deathSaves?: { successes: number; failures: number }
  stable?: true
  dead?: true
  fled?: true
}

export type SurfaceReactionRecord = {
  kind: "ignite" | "freeze" | "melt" | "conduct" | "douse"
  sourceIds: string[]
  createdIds: string[]
  affectedActors: string[]
}

export type SurfaceReactionResult<T extends SurfaceActor = SurfaceActor> = {
  characters: T[]
  state: HazardRuntimeState
  reactions: SurfaceReactionRecord[]
  saves: SaveRoll[]
  harm: Harm[]
  conditions: ConditionChange[]
  facts: string[]
}

export type SurfaceMoveResult<T extends SurfaceActor = SurfaceActor> = {
  characters: T[]
  state: HazardRuntimeState
  saves: SaveRoll[]
  harm: Harm[]
  conditions: ConditionChange[]
  facts: string[]
}

const MAX_REACTION_DEPTH = 4
const FLAMMABLE_KINDS: ReadonlySet<SurfaceKind> = new Set(["grease", "oil", "web"])
const DIFFICULT_SURFACE_KINDS: ReadonlySet<SurfaceKind> = new Set(["rubble", "ice", "grease", "web"])
const WATER_KINDS: ReadonlySet<SurfaceKind> = new Set(["water"])

const DEFAULT_FLARE_DICE = "2d4"
const DEFAULT_FIRE_DICE = "1d6"
const DEFAULT_ACID_DICE = "1d4"
const DEFAULT_LIGHTNING_DICE = "2d6"
const DEFAULT_SURFACE_DC = 12
const DEFAULT_LIGHTNING_DC = 13

const SPELL_SURFACE_KIND: Readonly<Record<string, SurfaceKind>> = {
  grease: "grease",
  web: "web",
  "wall-of-fire": "fire",
  "flaming-sphere": "fire",
  "incendiary-cloud": "fire",
  "sleet-storm": "ice",
  "fog-cloud": "steam",
  "stinking-cloud": "steam",
  cloudkill: "steam",
}

const CONSUMABLE_SPELLS: ReadonlySet<string> = new Set(["grease", "web"])

/** Map a spell id and/or SRD damage type to a reactive surface element, if any. */
export function spellElementOf(spellId?: string, damageType?: DamageTypeId): ReactionElement | undefined {
  if (spellId === "create-or-destroy-water" || spellId === "tidal-wave" || spellId === "control-water") return "water"
  if (damageType === "fire" || damageType === "cold" || damageType === "lightning" || damageType === "acid") return damageType
  return undefined
}

// ── Shape geometry (pure 2D ground plane) ────────────────────────────────────

/** Whether a grounded point lies inside a surface shape (flying creatures with `z > 0` are unaffected). */
export function pointInSurface(shape: SurfaceShape, point: Point | undefined): boolean {
  if (!point || heightAt(point) > 0) return false
  return inSolid(shape, { x: point.x, y: point.y })
}

/** Whether a straight segment from `from` to `to` enters or crosses a surface shape. */
export function segmentCrossesSurface(shape: SurfaceShape, from: Point, to: Point): boolean {
  if (heightAt(from) > 0 && heightAt(to) > 0) return false
  return pointInSurface(shape, to) || Boolean(spanThrough(shape, { x: from.x, y: from.y }, { x: to.x, y: to.y }))
}

function rectCorners(r: Extract<SurfaceShape, { kind: "rect" }>): Point[] {
  const cos = Math.cos(r.turn)
  const sin = Math.sin(r.turn)
  const offsets: readonly [number, number][] = [
    [r.halfWidth, r.halfDepth],
    [r.halfWidth, -r.halfDepth],
    [-r.halfWidth, -r.halfDepth],
    [-r.halfWidth, r.halfDepth],
  ]
  return offsets.map(([u, v]) => ({
    x: r.x + u * cos + v * sin,
    y: r.y - u * sin + v * cos,
  }))
}

function projectCorners(corners: readonly Point[], ax: number, ay: number): [number, number] {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const p of corners) {
    const d = p.x * ax + p.y * ay
    if (d < min) min = d
    if (d > max) max = d
  }
  return [min, max]
}

/** Exact 2D overlap check between two circles, a circle and a rotated rect, or two rotated rects (SAT). */
export function shapesOverlap(a: SurfaceShape, b: SurfaceShape): boolean {
  const PAD = 0.05
  if (a.kind === "circle" && b.kind === "circle") {
    return between2D(a, b) <= a.radius + b.radius + PAD
  }
  if (a.kind === "circle" && b.kind === "rect") {
    return circleOverlapsRect(a, b, PAD)
  }
  if (a.kind === "rect" && b.kind === "circle") {
    return circleOverlapsRect(b, a, PAD)
  }
  const ra = a as Extract<SurfaceShape, { kind: "rect" }>
  const rb = b as Extract<SurfaceShape, { kind: "rect" }>
  const ca = rectCorners(ra)
  const cb = rectCorners(rb)
  const axes: readonly [number, number][] = [
    [Math.cos(ra.turn), -Math.sin(ra.turn)],
    [Math.sin(ra.turn), Math.cos(ra.turn)],
    [Math.cos(rb.turn), -Math.sin(rb.turn)],
    [Math.sin(rb.turn), Math.cos(rb.turn)],
  ]
  for (const [ax, ay] of axes) {
    const [minA, maxA] = projectCorners(ca, ax, ay)
    const [minB, maxB] = projectCorners(cb, ax, ay)
    if (maxA + PAD < minB || maxB + PAD < minA) return false
  }
  return true
}

function circleOverlapsRect(c: Extract<SurfaceShape, { kind: "circle" }>, r: Extract<SurfaceShape, { kind: "rect" }>, pad: number): boolean {
  const dx = c.x - r.x
  const dy = c.y - r.y
  const cos = Math.cos(r.turn)
  const sin = Math.sin(r.turn)
  const lx = dx * cos - dy * sin
  const ly = dx * sin + dy * cos
  const cx = Math.max(-r.halfWidth, Math.min(r.halfWidth, lx))
  const cy = Math.max(-r.halfDepth, Math.min(r.halfDepth, ly))
  return Math.hypot(lx - cx, ly - cy) <= c.radius + pad
}

function samplePointsOf(shape: SurfaceShape): Point[] {
  if (shape.kind === "circle") {
    const pts: Point[] = [{ x: shape.x, y: shape.y }]
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      pts.push({ x: shape.x + Math.cos(a) * shape.radius * 0.9, y: shape.y + Math.sin(a) * shape.radius * 0.9 })
    }
    return pts
  }
  return [{ x: shape.x, y: shape.y }, ...rectCorners(shape)]
}

/** Whether a surface shape overlaps open (unfrozen) floor water rings. */
export function shapeOverlapsWater(shape: SurfaceShape, water: Water | undefined, frozen: readonly SurfaceShape[] = []): boolean {
  if (!water?.length) return false
  const isUnfrozenWater = (p: Point) => inWater(water, p) && !frozen.some((ice) => pointInSurface(ice, p))
  for (const p of samplePointsOf(shape)) {
    if (isUnfrozenWater(p)) return true
  }
  for (const ring of water) {
    for (const p of ring) {
      if (pointInSurface(shape, p) && !frozen.some((ice) => pointInSurface(ice, p))) return true
    }
  }
  return false
}

/** BFS connected-component expansion over overlapping surfaces of matching kinds. */
export function connectedSurfaces(
  surfaces: readonly SurfaceRegion[],
  seedIds: ReadonlySet<string>,
  allowedKinds: ReadonlySet<SurfaceKind>
): SurfaceRegion[] {
  const eligible = surfaces.filter((s) => allowedKinds.has(s.kind))
  const visited = new Set<string>()
  const queue: SurfaceRegion[] = []
  for (const s of eligible) {
    if (seedIds.has(s.id)) {
      visited.add(s.id)
      queue.push(s)
    }
  }
  const result: SurfaceRegion[] = []
  while (queue.length > 0) {
    const cur = queue.shift()!
    result.push(cur)
    for (const other of eligible) {
      if (visited.has(other.id)) continue
      if (shapesOverlap(cur.shape, other.shape)) {
        visited.add(other.id)
        queue.push(other)
      }
    }
  }
  return result
}

// ── Unified active surfaces ──────────────────────────────────────────────────

function shapeFromSolid(solid: Solid): SurfaceShape {
  return solid.kind === "circle"
    ? { kind: "circle", x: solid.x, y: solid.y, radius: solid.radius }
    : { kind: "rect", x: solid.x, y: solid.y, halfWidth: solid.halfWidth, halfDepth: solid.halfDepth, turn: solid.turn }
}

/** Convert a static `SetHazard` on a `Floor` into a unified `SurfaceRegion`. */
export function surfaceFromSetHazard(hazard: SetHazard, encounterId?: string): SurfaceRegion {
  // Stone hearths are permanent architectural fire sources; braziers, fuses, and ice can be doused or melted.
  const isPermanentHearth = hazard.kind === "fire" && (hazard.id.includes("hearth") || hazard.label.includes("hearth"))
  const permanent = hazard.kind === "rubble" || isPermanentHearth
  return {
    id: `set:${hazard.id}`,
    ...(encounterId ? { encounterId } : {}),
    kind: hazard.kind,
    shape: shapeFromSolid(hazard.shape),
    label: hazard.label,
    source: "set",
    ...(permanent ? { permanent: true } : {}),
    dc: DEFAULT_SURFACE_DC,
    ...(hazard.kind === "fire" ? { damageDice: DEFAULT_FIRE_DICE } : {}),
  }
}

/** Collect every active ground surface in an encounter: set hazards, dynamic runtime surfaces, and spell floor areas. */
export function activeSurfaces(args: {
  floor?: Floor
  characters?: readonly SurfaceActor[]
  state?: Partial<HazardRuntimeState>
  encounterId?: string
}): SurfaceRegion[] {
  const dynamic = (args.state?.surfaces ?? []).filter(
    (s) => !args.encounterId || !s.encounterId || s.encounterId === args.encounterId
  )
  const replaced = new Set<string>()
  for (const s of dynamic) {
    if (s.replacesId) replaced.add(s.replacesId)
  }

  const out: SurfaceRegion[] = []

  // 1. Static set hazards (unless suppressed/transformed by a dynamic surface's `replacesId`).
  for (const hazard of args.floor?.hazards ?? []) {
    // The powder train is cold before ignition and after a snuff or blast.
    if (args.encounterId === "into-the-catacombs" && hazard.id === "fire-patch" && args.state?.traps?.["into-the-catacombs:fire-patch"] !== "detected") continue
    const region = surfaceFromSetHazard(hazard, args.encounterId)
    if (!replaced.has(region.id) && !replaced.has(hazard.id)) {
      out.push(region)
    }
  }

  // 2. Dynamic persisted surfaces (spilled oil, ignited ground, frozen water, steam clouds, melted puddles).
  for (const s of dynamic) {
    out.push(s)
  }

  // 3. Active spell areas on the floor (`Grease`, `Web`, `Wall of Fire`, `Sleet Storm`, `Fog Cloud`, etc.).
  for (const area of floorAreas(args.characters ?? [])) {
    const kind = SPELL_SURFACE_KIND[area.spell.id]
    if (!kind) continue
    const id = `spell:${area.spell.id}:${area.by}`
    if (replaced.has(id)) continue
    out.push({
      id,
      ...(args.encounterId ? { encounterId: args.encounterId } : {}),
      kind,
      shape: shapeFromSolid(areaShape(area)),
      label: area.spell.name.toLowerCase(),
      source: "spell",
      by: area.by,
      spellId: area.spell.id,
      ...(area.rules.obscures ? { obscures: "heavy" as const } : {}),
    })
  }

  return out
}

/** Difficult Terrain (`cost: 2`) shapes from non-spell surfaces (`rubble`, `ice`, dynamic `grease`/`web`). */
export function surfaceRoughGround(surfaces: readonly SurfaceRegion[]): Rough[] {
  return surfaces
    .filter((s) => s.source !== "spell" && DIFFICULT_SURFACE_KINDS.has(s.kind))
    .map((s) => ({ shape: s.shape, cost: 2 }))
}

/** Walkable ice shapes (used so `walk()` can cross frozen stretches of `Floor.water` on foot). */
export function frozenWaterShapes(surfaces: readonly SurfaceRegion[]): Solid[] {
  return surfaces.filter((s) => s.kind === "ice").map((s) => s.shape)
}

/** Whether a line of sight between two points is blocked by a heavily obscuring `steam` surface. */
export function surfaceFogBlocked(surfaces: readonly SurfaceRegion[], from: Point, to: Point): boolean {
  return surfaces.some(
    (s) =>
      s.kind === "steam" &&
      s.obscures === "heavy" &&
      (inSolid(s.shape, from) || inSolid(s.shape, to) || Boolean(spanThrough(s.shape, from, to)))
  )
}

// ── State helpers ────────────────────────────────────────────────────────────

function writeSurfaces(state: HazardRuntimeState, surfaces: SurfaceRegion[]): HazardRuntimeState {
  const next: HazardRuntimeState = { ...state }
  if (surfaces.length > 0) {
    next.surfaces = surfaces
  } else {
    delete next.surfaces
  }
  return next
}

function nextSurfaceId(existing: readonly SurfaceRegion[], prefix: string): string {
  const used = new Set(existing.map((s) => s.id))
  for (let i = 1; i < 1000; i++) {
    const candidate = `${prefix}-${i}`
    if (!used.has(candidate)) return candidate
  }
  return `${prefix}-${existing.length + 1}`
}

function removeSpellAreaFromCaster<T extends SurfaceActor>(characters: T[], spellId: string, casterId: string): T[] {
  return characters.map((c) => {
    if (c.id !== casterId || !c.spellEffects?.length) return c
    const kept = c.spellEffects.filter((e) => !(e.spell === spellId && e.by === casterId))
    if (kept.length === c.spellEffects.length) return c
    const concentration = c.concentration?.spell === spellId ? undefined : c.concentration
    return {
      ...c,
      spellEffects: kept,
      ...(concentration ? { concentration } : { concentration: undefined }),
    }
  })
}

function applySaveDamage<T extends SurfaceActor>(args: {
  characters: T[]
  victimId: string
  dice: string
  damageType: DamageTypeId
  dc: number
  ability: "dex" | "con"
  halfOnSuccess: boolean
  ignitesOnFail?: boolean
  proneOnFail?: boolean
  actorId?: string
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
  sourceLabel: string
  saves: SaveRoll[]
  harm: Harm[]
  conditions: ConditionChange[]
  facts: string[]
}): T[] {
  let characters = args.characters
  let live = characters.find((c) => c.id === args.victimId)
  if (!live || isDead(live)) return characters

  const save = rollSave({
    target: live,
    ability: args.ability,
    dc: args.dc,
    d20: args.d20,
    roll: args.roll,
    characters,
    magical: false,
  })
  args.saves.push(save)

  const rolled = rollDamage([{ dice: args.dice, type: args.damageType }], args.roll)
  const [part] = rolled.parts
  let oilBonus = 0
  if (args.damageType === "fire") {
    const oil = consumeOilBonus(live)
    live = oil.character
    oilBonus = oil.bonus
  }
  const baseTotal = rolled.total + oilBonus
  const afterSave = save.success ? (args.halfOnSuccess ? Math.floor(baseTotal / 2) : 0) : baseTotal
  const taken =
    afterSave > 0
      ? damageTaken(
          { parts: [{ type: args.damageType, dice: part?.dice ?? [], sides: part?.sides, bonus: oilBonus, total: afterSave }], total: afterSave },
          defensesOf(live)
        )
      : 0

  if (taken > 0) {
    live = afterHarm(withDamage(live, taken, { rules: args.rules, types: [args.damageType] }).character)
    args.harm.push({
      target: live.id,
      kind: "damage",
      dice: part?.dice ?? [],
      sides: part?.sides,
      bonus: oilBonus,
      type: args.damageType,
      amount: taken,
    })
  }

  const extras: string[] = []
  if (!save.success && args.ignitesOnFail && !isDead(live)) {
    const lit = ignite(live, args.actorId ?? live.id, args.floor)
    live = lit.character
    if (lit.ignited) extras.push("starts Burning")
  }
  if (!save.success && args.proneOnFail && !isDead(live)) {
    const proned = withCondition(live, { id: "prone", span: "turn" }, { present: characters })
    live = proned.character
    if (proned.given) {
      args.conditions.push({ target: live.id, condition: "prone" })
      extras.push("falls Prone")
    }
  }

  characters = characters.map((c) => (c.id === live!.id ? live! : c))
  const extraText = extras.length ? ` and ${extras.join(" and ")}` : ""
  args.facts.push(
    `${live.name} ${save.success ? "succeeds on" : "fails"} the DC ${args.dc} ${args.ability.toUpperCase()} save (${save.total}) against ${args.sourceLabel} and takes ${taken} ${args.damageType} damage${extraText}.`
  )
  return characters
}

// ── Elemental Reaction Engine ────────────────────────────────────────────────

type QueuedTrigger = {
  element: ReactionElement
  area: SurfaceShape
  intense: boolean
  depth: number
  excludeIds: ReadonlySet<string>
}

/**
 * Resolve deterministic elemental reactions when an overlapping spell, burning creature, thrown flask/torch,
 * or destroyed prop applies an element (`fire`, `cold`, `lightning`, `water`, `acid`) to `area`.
 *
 * Includes an explicit cycle guard (`MAX_REACTION_DEPTH` + per-surface reaction tracking + per-actor dedup)
 * so arbitrarily nested chains always terminate deterministically.
 */
export function triggerSurfaceReaction<T extends SurfaceActor>(args: {
  encounterId?: string
  element: ReactionElement
  area: SurfaceShape
  intense?: boolean
  dc?: number
  by?: string
  characters: readonly T[]
  floor?: Floor
  state?: Partial<HazardRuntimeState>
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): SurfaceReactionResult<T> {
  let state = normalizeHazardState(args.state)
  let characters = [...args.characters]
  const reactions: SurfaceReactionRecord[] = []
  const saves: SaveRoll[] = []
  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const facts: string[] = []

  const dc = args.dc ?? DEFAULT_SURFACE_DC
  const processed = new Set<string>()
  const flaredActors = new Set<string>()
  const shockedActors = new Set<string>()
  const slippedActors = new Set<string>()
  const queue: QueuedTrigger[] = [
    {
      element: args.element,
      area: args.area,
      intense: Boolean(args.intense),
      depth: 0,
      excludeIds: new Set<string>(),
    },
  ]

  while (queue.length > 0) {
    const job = queue.shift()!
    if (job.depth >= MAX_REACTION_DEPTH) continue

    const currentSurfaces = activeSurfaces({
      floor: args.floor,
      characters,
      state,
      encounterId: args.encounterId,
    }).filter((s) => !job.excludeIds.has(s.id))

    const dynamicList = [...(state.surfaces ?? [])]
    const persist = (nextDynamic: SurfaceRegion[]) => {
      state = writeSurfaces(state, nextDynamic)
    }

    // ── 1. FIRE + GREASE / OIL / WEB -> Ignite entire connected flammable network ──
    if (job.element === "fire") {
      const hitFlammable = currentSurfaces.filter(
        (s) => FLAMMABLE_KINDS.has(s.kind) && shapesOverlap(s.shape, job.area) && !processed.has(`${s.id}:ignite`)
      )
      if (hitFlammable.length > 0) {
        const seeds = new Set(hitFlammable.map((s) => s.id))
        const network = connectedSurfaces(currentSurfaces, seeds, FLAMMABLE_KINDS).filter((s) => !processed.has(`${s.id}:ignite`))
        if (network.length > 0) {
          const sourceIds: string[] = []
          const createdIds: string[] = []
          const affectedActors: string[] = []
          let nextDynamic = [...dynamicList]

          for (const surf of network) {
            processed.add(`${surf.id}:ignite`)
            sourceIds.push(surf.id)

            // Consume dynamic flammable surface or active spell floor effect
            if (surf.source === "spell" && surf.spellId && surf.by && CONSUMABLE_SPELLS.has(surf.spellId)) {
              characters = removeSpellAreaFromCaster(characters, surf.spellId, surf.by)
            } else {
              nextDynamic = nextDynamic.filter((d) => d.id !== surf.id)
            }

            const fireId = nextSurfaceId(nextDynamic, "ignited-fire")
            processed.add(`${fireId}:ignite`)
            const burning: SurfaceRegion = {
              id: fireId,
              ...(args.encounterId ? { encounterId: args.encounterId } : {}),
              kind: "fire",
              shape: { ...surf.shape },
              label: `burning ${surf.label}`,
              source: "reaction",
              roundsLeft: 2,
              dc,
              damageDice: DEFAULT_FIRE_DICE,
              ...(args.by ? { by: args.by } : {}),
              ...(surf.source === "set" ? { replacesId: surf.id } : {}),
            }
            nextDynamic.push(burning)
            createdIds.push(fireId)
          }

          persist(nextDynamic)
          const labels = [...new Set(network.map((s) => s.label))].join(" and ")
          facts.push(`Flames roar across the ${labels}, igniting the connected surface into a blazing fire!`)

          // Instant flare damage to every grounded living creature standing in ANY ignited region
          for (const actor of characters) {
            if (isDead(actor) || hasFled(actor) || flaredActors.has(actor.id)) continue
            if (!network.some((s) => pointInSurface(s.shape, actor.position))) continue
            flaredActors.add(actor.id)
            affectedActors.push(actor.id)
            characters = applySaveDamage({
              characters,
              victimId: actor.id,
              dice: DEFAULT_FLARE_DICE,
              damageType: "fire",
              dc,
              ability: "dex",
              halfOnSuccess: true,
              ignitesOnFail: true,
              actorId: args.by,
              floor: args.floor,
              d20: args.d20,
              roll: args.roll,
              rules: args.rules,
              sourceLabel: `the ignited ${labels}`,
              saves,
              harm,
              conditions,
              facts,
            })
          }

          reactions.push({ kind: "ignite", sourceIds, createdIds, affectedActors })

          // Enqueue secondary fire over newly ignited shapes (e.g. to melt adjacent ice), excluding self
          const exclude = new Set(createdIds)
          for (const surf of network) {
            queue.push({ element: "fire", area: surf.shape, intense: true, depth: job.depth + 1, excludeIds: exclude })
          }
        }
      }

      // ── 2. FIRE + ICE -> Melt ice into water (+ brief steam if intense) ──
      const currentAfterIgnite = activeSurfaces({
        floor: args.floor,
        characters,
        state,
        encounterId: args.encounterId,
      }).filter((s) => !job.excludeIds.has(s.id))
      const hitIce = currentAfterIgnite.filter(
        (s) => s.kind === "ice" && shapesOverlap(s.shape, job.area) && !processed.has(`${s.id}:melt`)
      )
      if (hitIce.length > 0) {
        const sourceIds: string[] = []
        const createdIds: string[] = []
        let nextDynamic = [...(state.surfaces ?? [])]

        for (const ice of hitIce) {
          processed.add(`${ice.id}:melt`)
          sourceIds.push(ice.id)
          if (ice.source !== "set" && ice.source !== "spell") {
            nextDynamic = nextDynamic.filter((d) => d.id !== ice.id)
          }

          const waterId = nextSurfaceId(nextDynamic, "melted-water")
          processed.add(`${waterId}:freeze`)
          const puddle: SurfaceRegion = {
            id: waterId,
            ...(args.encounterId ? { encounterId: args.encounterId } : {}),
            kind: "water",
            shape: { ...ice.shape },
            label: "melted water",
            source: "reaction",
            roundsLeft: 5,
            ...(ice.source === "set" || ice.source === "spell" ? { replacesId: ice.id } : {}),
          }
          nextDynamic.push(puddle)
          createdIds.push(waterId)

          if (job.intense) {
            const steamId = nextSurfaceId(nextDynamic, "steam")
            nextDynamic.push({
              id: steamId,
              ...(args.encounterId ? { encounterId: args.encounterId } : {}),
              kind: "steam",
              shape: { ...ice.shape },
              label: "billowing steam",
              source: "reaction",
              roundsLeft: 1,
              obscures: "heavy",
            })
            createdIds.push(steamId)
          }
        }

        persist(nextDynamic)
        facts.push(
          job.intense
            ? `Intense fire melts the ice into water, throwing up a brief cloud of obscuring steam.`
            : `Fire melts the ice back into water.`
        )
        reactions.push({ kind: "melt", sourceIds, createdIds, affectedActors: [] })
      }
      continue
    }

    // ── 3. COLD + WATER -> Freeze water into walkable slippery ice ──
    if (job.element === "cold") {
      const hitWater = currentSurfaces.filter(
        (s) => s.kind === "water" && shapesOverlap(s.shape, job.area) && !processed.has(`${s.id}:freeze`)
      )
      const activeIceShapes = currentSurfaces.filter((s) => s.kind === "ice").map((s) => s.shape)
      const hitsFloorWater =
        hitWater.length === 0 &&
        shapeOverlapsWater(job.area, args.floor?.water, activeIceShapes) &&
        !processed.has(`floor-water:${Math.round(job.area.x)},${Math.round(job.area.y)}:freeze`)

      if (hitWater.length > 0 || hitsFloorWater) {
        const sourceIds: string[] = []
        const createdIds: string[] = []
        const affectedActors: string[] = []
        let nextDynamic = [...dynamicList]
        const frozenShapes: SurfaceShape[] = []

        for (const w of hitWater) {
          processed.add(`${w.id}:freeze`)
          sourceIds.push(w.id)
          nextDynamic = nextDynamic.filter((d) => d.id !== w.id)
          const iceId = nextSurfaceId(nextDynamic, "frozen-ice")
          processed.add(`${iceId}:melt`)
          nextDynamic.push({
            id: iceId,
            ...(args.encounterId ? { encounterId: args.encounterId } : {}),
            kind: "ice",
            shape: { ...w.shape },
            label: "frozen ice",
            source: "reaction",
            roundsLeft: 5,
            dc,
            ...(args.by ? { by: args.by } : {}),
            ...(w.replacesId ? { replacesId: w.replacesId } : {}),
          })
          createdIds.push(iceId)
          frozenShapes.push(w.shape)
        }

        if (hitsFloorWater) {
          const floorWaterKey = `floor-water:${Math.round(job.area.x)},${Math.round(job.area.y)}`
          processed.add(`${floorWaterKey}:freeze`)
          sourceIds.push("floor-water")
          const iceId = nextSurfaceId(nextDynamic, "frozen-water")
          processed.add(`${iceId}:melt`)
          nextDynamic.push({
            id: iceId,
            ...(args.encounterId ? { encounterId: args.encounterId } : {}),
            kind: "ice",
            shape: { ...job.area },
            label: "frozen water",
            source: "reaction",
            roundsLeft: 5,
            dc,
            ...(args.by ? { by: args.by } : {}),
          })
          createdIds.push(iceId)
          frozenShapes.push(job.area)
        }

        persist(nextDynamic)
        facts.push(`Biting cold freezes the water into a slick, walkable sheet of ice!`)

        // Creatures standing in the water as it freezes must save vs falling Prone
        for (const actor of characters) {
          if (isDead(actor) || hasFled(actor) || isDown(actor) || slippedActors.has(actor.id)) continue
          if (!frozenShapes.some((sh) => pointInSurface(sh, actor.position))) continue
          slippedActors.add(actor.id)
          affectedActors.push(actor.id)
          const save = rollSave({ target: actor, ability: "dex", dc, d20: args.d20, roll: args.roll, characters, magical: false })
          saves.push(save)
          if (!save.success) {
            const proned = withCondition(actor, { id: "prone", span: "turn" }, { present: characters })
            characters = characters.map((c) => (c.id === actor.id ? proned.character : c))
            if (proned.given) conditions.push({ target: actor.id, condition: "prone" })
            facts.push(`${actor.name} fails the DC ${dc} DEX save (${save.total}) on the sudden ice and falls Prone!`)
          } else {
            facts.push(`${actor.name} succeeds on the DC ${dc} DEX save (${save.total}) and keeps their footing on the ice.`)
          }
        }

        reactions.push({ kind: "freeze", sourceIds, createdIds, affectedActors })
      }

      // Cold also douses non-permanent fire (shared with water below)
      const currentAfterFreeze = activeSurfaces({
        floor: args.floor,
        characters,
        state,
        encounterId: args.encounterId,
      }).filter((s) => !job.excludeIds.has(s.id))
      const doused = douseFires({
        surfaces: currentAfterFreeze,
        area: job.area,
        element: "cold",
        state,
        characters,
        encounterId: args.encounterId,
        processed,
        facts,
      })
      state = doused.state
      characters = doused.characters
      if (doused.record) reactions.push(doused.record)
      continue
    }

    // ── 4. WATER + FIRE -> Douse non-permanent fire into obscuring steam ──
    if (job.element === "water") {
      const doused = douseFires({
        surfaces: currentSurfaces,
        area: job.area,
        element: "water",
        state,
        characters,
        encounterId: args.encounterId,
        processed,
        facts,
      })
      state = doused.state
      characters = doused.characters
      if (doused.record) reactions.push(doused.record)
      continue
    }

    // ── 5. LIGHTNING + WATER -> Conduct across the entire connected water body ──
    if (job.element === "lightning") {
      const hitWater = currentSurfaces.filter(
        (s) => s.kind === "water" && shapesOverlap(s.shape, job.area) && !processed.has(`${s.id}:conduct`)
      )
      const activeIceShapes = currentSurfaces.filter((s) => s.kind === "ice").map((s) => s.shape)
      const hitsFloorWater = shapeOverlapsWater(job.area, args.floor?.water, activeIceShapes)
      const seeds = new Set(hitWater.map((s) => s.id))
      const connectedWater = connectedSurfaces(currentSurfaces, seeds, WATER_KINDS).filter((s) => !processed.has(`${s.id}:conduct`))

      // If any connected water surface also touches floor.water, include floor.water in the conduction body
      const touchesFloorWater =
        hitsFloorWater || connectedWater.some((w) => shapeOverlapsWater(w.shape, args.floor?.water, activeIceShapes))

      // If lightning hit floor.water directly, also pick up dynamic water puddles touching floor.water
      if (touchesFloorWater && args.floor?.water?.length) {
        const extraSeeds = new Set<string>(connectedWater.map((w) => w.id))
        for (const s of currentSurfaces) {
          if (s.kind === "water" && !processed.has(`${s.id}:conduct`) && shapeOverlapsWater(s.shape, args.floor.water, activeIceShapes)) {
            extraSeeds.add(s.id)
          }
        }
        const expanded = connectedSurfaces(currentSurfaces, extraSeeds, WATER_KINDS).filter((s) => !processed.has(`${s.id}:conduct`))
        connectedWater.splice(0, connectedWater.length, ...expanded)
      }

      const floorKey = "floor-water:conduct"
      const canConductFloor = touchesFloorWater && !processed.has(floorKey)
      if (connectedWater.length > 0 || canConductFloor) {
        const sourceIds: string[] = []
        const affectedActors: string[] = []
        for (const w of connectedWater) {
          processed.add(`${w.id}:conduct`)
          sourceIds.push(w.id)
        }
        if (canConductFloor) {
          processed.add(floorKey)
          sourceIds.push("floor-water")
        }

        const inWaterBody = (point: Point | undefined): boolean => {
          if (!point || heightAt(point) > 0) return false
          if (connectedWater.some((w) => pointInSurface(w.shape, point))) return true
          if (
            canConductFloor &&
            args.floor?.water &&
            inWater(args.floor.water, point) &&
            !activeIceShapes.some((ice) => pointInSurface(ice, point))
          ) {
            return true
          }
          return false
        }

        const arcDc = args.dc ?? DEFAULT_LIGHTNING_DC
        const victims = characters.filter((c) => !isDead(c) && !hasFled(c) && !shockedActors.has(c.id) && inWaterBody(c.position))
        if (victims.length > 0) {
          facts.push(`Lightning arcs across the connected water, electrifying everyone standing in it!`)
          for (const v of victims) {
            shockedActors.add(v.id)
            affectedActors.push(v.id)
            characters = applySaveDamage({
              characters,
              victimId: v.id,
              dice: DEFAULT_LIGHTNING_DICE,
              damageType: "lightning",
              dc: arcDc,
              ability: "dex",
              halfOnSuccess: true,
              actorId: args.by,
              floor: args.floor,
              d20: args.d20,
              roll: args.roll,
              rules: args.rules,
              sourceLabel: "the electrified water",
              saves,
              harm,
              conditions,
              facts,
            })
          }
        } else {
          facts.push(`Lightning crackles harmlessly across the empty water.`)
        }
        reactions.push({ kind: "conduct", sourceIds, createdIds: [], affectedActors })
      }
    }
  }

  return { characters, state, reactions, saves, harm, conditions, facts }
}

function douseFires<T extends SurfaceActor>(args: {
  surfaces: readonly SurfaceRegion[]
  area: SurfaceShape
  element: "water" | "cold"
  state: HazardRuntimeState
  characters: T[]
  encounterId?: string
  processed: Set<string>
  facts: string[]
}): { state: HazardRuntimeState; characters: T[]; record?: SurfaceReactionRecord } {
  let state = args.state
  let characters = args.characters
  const hitFires = args.surfaces.filter(
    (s) => s.kind === "fire" && !s.permanent && shapesOverlap(s.shape, args.area) && !args.processed.has(`${s.id}:douse`)
  )
  const burningInside = characters.filter(
    (c) => !isDead(c) && isBurning(c) && pointInSurface(args.area, c.position)
  )

  if (hitFires.length === 0 && burningInside.length === 0) {
    return { state, characters }
  }

  const sourceIds: string[] = []
  const createdIds: string[] = []
  const affectedActors: string[] = []
  let nextDynamic = [...(state.surfaces ?? [])]

  for (const fire of hitFires) {
    args.processed.add(`${fire.id}:douse`)
    sourceIds.push(fire.id)
    if (fire.source !== "set" && fire.source !== "spell") {
      nextDynamic = nextDynamic.filter((d) => d.id !== fire.id)
    }
    const steamId = nextSurfaceId(nextDynamic, "steam")
    nextDynamic.push({
      id: steamId,
      ...(args.encounterId ? { encounterId: args.encounterId } : {}),
      kind: "steam",
      shape: { ...fire.shape },
      label: "hissing steam",
      source: "reaction",
      roundsLeft: 2,
      obscures: "heavy",
      ...(fire.source === "set" || fire.source === "spell" ? { replacesId: fire.id } : {}),
    })
    createdIds.push(steamId)
  }

  if (hitFires.length > 0) {
    state = writeSurfaces(state, nextDynamic)
    const how = args.element === "cold" ? "Biting cold snuffs out" : "Water douses"
    args.facts.push(`${how} the flames in a hiss of obscuring steam!`)
  }

  for (const c of burningInside) {
    const out = extinguish(c, args.element === "water" ? "water" : "doused")
    if (out.extinguished) {
      affectedActors.push(c.id)
      characters = characters.map((x) => (x.id === c.id ? out.character : x))
      if (out.fact) args.facts.push(out.fact)
    }
  }

  return {
    state,
    characters,
    record: { kind: "douse", sourceIds, createdIds, affectedActors },
  }
}

// ── Placing / Spilling New Surfaces ──────────────────────────────────────────

/**
 * Place a new dynamic ground surface (from a smashed oil/water/acid barrel, toppled brazier,
 * thrown flask, or spell) into `HazardRuntimeState.surfaces` and immediately resolve any
 * overlapping elemental reactions (e.g. oil spilling onto a burning brazier or hearth ignites!).
 */
export function addSurface<T extends SurfaceActor>(args: {
  encounterId?: string
  kind: SurfaceKind
  shape: SurfaceShape
  label: string
  source: SurfaceSource
  roundsLeft?: number
  dc?: number
  damageDice?: string
  by?: string
  intense?: boolean
  characters: readonly T[]
  floor?: Floor
  state?: Partial<HazardRuntimeState>
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): SurfaceReactionResult<T> & { surfaceId: string } {
  let state = normalizeHazardState(args.state)
  let characters = [...args.characters]
  const currentDynamic = [...(state.surfaces ?? [])]
  const surfaceId = nextSurfaceId(currentDynamic, `${args.source}-${args.kind}`)
  const region: SurfaceRegion = {
    id: surfaceId,
    ...(args.encounterId ? { encounterId: args.encounterId } : {}),
    kind: args.kind,
    shape: { ...args.shape },
    label: args.label,
    source: args.source,
    ...(args.roundsLeft !== undefined ? { roundsLeft: args.roundsLeft } : {}),
    ...(args.dc !== undefined ? { dc: args.dc } : {}),
    ...(args.damageDice ? { damageDice: args.damageDice } : {}),
    ...(args.by ? { by: args.by } : {}),
    ...(args.kind === "steam" ? { obscures: "heavy" as const } : {}),
  }

  // Check for existing surfaces BEFORE inserting this one (so a fire patch doesn't self-react).
  const beforeSurfaces = activeSurfaces({
    floor: args.floor,
    characters,
    state,
    encounterId: args.encounterId,
  })

  state = writeSurfaces(state, [...currentDynamic, region])

  // If spilling flammable liquid (`oil`/`grease`/`web`) onto an existing fire or a Burning creature -> ignite!
  if (FLAMMABLE_KINDS.has(args.kind)) {
    const overlapsFire = beforeSurfaces.some((s) => s.kind === "fire" && shapesOverlap(s.shape, args.shape))
    const overlapsBurningActor = characters.some((c) => !isDead(c) && isBurning(c) && pointInSurface(args.shape, c.position))
    if (overlapsFire || overlapsBurningActor) {
      const res = triggerSurfaceReaction({
        encounterId: args.encounterId,
        element: "fire",
        area: args.shape,
        intense: args.intense,
        dc: args.dc,
        by: args.by,
        characters,
        floor: args.floor,
        state,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      return { ...res, surfaceId }
    }
  }

  // If placing fire (e.g. toppled brazier, detonated barrel, Alchemist's Fire), react against pre-existing flammable/ice surfaces!
  if (args.kind === "fire") {
    const hasTarget = beforeSurfaces.some(
      (s) => (FLAMMABLE_KINDS.has(s.kind) || s.kind === "ice") && shapesOverlap(s.shape, args.shape)
    )
    if (hasTarget) {
      const res = triggerSurfaceReaction({
        encounterId: args.encounterId,
        element: "fire",
        area: args.shape,
        intense: args.intense,
        dc: args.dc,
        by: args.by,
        characters,
        floor: args.floor,
        state,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      return { ...res, surfaceId }
    }
  }

  // If spilling water (e.g. smashed water barrel, Create Water), douse any overlapping non-permanent fire!
  if (args.kind === "water") {
    const hasFireOrBurning =
      beforeSurfaces.some((s) => s.kind === "fire" && !s.permanent && shapesOverlap(s.shape, args.shape)) ||
      characters.some((c) => !isDead(c) && isBurning(c) && pointInSurface(args.shape, c.position))
    if (hasFireOrBurning) {
      const res = triggerSurfaceReaction({
        encounterId: args.encounterId,
        element: "water",
        area: args.shape,
        dc: args.dc,
        by: args.by,
        characters,
        floor: args.floor,
        state,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      return { ...res, surfaceId }
    }
  }

  return { characters, state, reactions: [], saves: [], harm: [], conditions: [], facts: [], surfaceId }
}

// ── Movement & Round-End Resolution for Set Hazards and Surfaces ─────────────

const surfaceMark = (id: string) => `surface:${id}`

const touchedSurface = (actor: { turnEffects?: readonly TurnEffect[] }, id: string): boolean =>
  Boolean(actor.turnEffects?.some((e) => e.id === surfaceMark(id)))

const markSurfaceTouched = <T extends { turnEffects?: readonly TurnEffect[] }>(actor: T, id: string, by: string): T => ({
  ...actor,
  turnEffects: [...(actor.turnEffects ?? []).filter((e) => e.id !== surfaceMark(id)), { id: surfaceMark(id), by, turns: 1 }],
})

/**
 * Resolve set hazards and dynamic surfaces crossed during a movement leg (`from -> to`).
 * - `rubble`: Difficult Terrain (cost applied in `takeMove`)
 * - `ice`: Difficult Terrain + DEX save (DC 12) on entry or when Dashing across it, or fall Prone
 * - `fire`: Fire damage (1d6, DEX save DC 12 for half) + Burning on failed save (once per turn per surface)
 * - `acid`: Acid damage (1d4, DEX save DC 12 for half, once per turn per surface)
 * - `water`: Extinguishes Burning if the mover steps into water
 * - Burning mover entering `oil`/`grease`/`web`/`ice`: Triggers a `"fire"` surface reaction!
 */
export function resolveSurfacesOnMove<T extends SurfaceActor>(args: {
  characters: readonly T[]
  moverId: string
  from: Point
  to: Point
  floor?: Floor
  state?: Partial<HazardRuntimeState>
  encounterId?: string
  dash?: boolean
  arrives?: boolean
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): SurfaceMoveResult<T> {
  let state = normalizeHazardState(args.state)
  let characters = args.characters.map((c) => (c.id === args.moverId ? { ...c, position: { ...args.to } } : c))
  const saves: SaveRoll[] = []
  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const facts: string[] = []

  const getMover = () => characters.find((c) => c.id === args.moverId)
  const moverStart = getMover()
  if (!moverStart || isDead(moverStart) || (heightAt(args.from) > 0 && heightAt(args.to) > 0)) {
    return { characters, state, saves, harm, conditions, facts }
  }

  // Only handle non-spell surfaces here (spell areas are already handled by `areasWalked` / `lasting-areas.ts`).
  // Exception: a Burning creature moving into a spell's Grease/Web/Sleet Storm still ignites/melts it!
  const allSurfaces = activeSurfaces({
    floor: args.floor,
    characters,
    state,
    encounterId: args.encounterId,
  })

  // Burning creature moving into flammable or icy ground triggers fire reaction!
  if (isBurning(moverStart)) {
    const reactiveHit = allSurfaces.find(
      (s) =>
        (FLAMMABLE_KINDS.has(s.kind) || s.kind === "ice") &&
        (args.arrives ? pointInSurface(s.shape, args.to) : segmentCrossesSurface(s.shape, args.from, args.to))
    )
    if (reactiveHit) {
      const reacted = triggerSurfaceReaction({
        encounterId: args.encounterId,
        element: "fire",
        area: { kind: "circle", x: args.to.x, y: args.to.y, radius: 2.5 },
        by: moverStart.id,
        characters,
        floor: args.floor,
        state,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      characters = reacted.characters
      state = reacted.state
      saves.push(...reacted.saves)
      harm.push(...reacted.harm)
      conditions.push(...reacted.conditions)
      facts.push(...reacted.facts)
      // Mark newly created fire surfaces as already touched by the mover on this step so they aren't double-damaged.
      const createdIds = reacted.reactions.flatMap((r) => r.createdIds)
      if (createdIds.length > 0) {
        characters = characters.map((c) => {
          if (c.id !== args.moverId) return c
          let marked = c
          for (const cid of createdIds) marked = markSurfaceTouched(marked, cid, c.id)
          return marked
        })
      }
    }
  }

  // Re-read surfaces after any chain reaction
  const liveSurfaces = activeSurfaces({
    floor: args.floor,
    characters,
    state,
    encounterId: args.encounterId,
  }).filter((s) => s.source !== "spell")

  for (const surface of liveSurfaces) {
    const mover = getMover()
    if (!mover || isDead(mover)) break

    const startedIn = pointInSurface(surface.shape, args.from)
    const crossed = args.arrives ? pointInSurface(surface.shape, args.to) : segmentCrossesSurface(surface.shape, args.from, args.to)
    if (!crossed) continue
    const entered = !startedIn

    if (surface.kind === "ice") {
      // DEX save on entry OR when Dashing across ice
      if ((entered || args.dash) && !isDown(mover) && !touchedSurface(mover, surface.id)) {
        const dc = surface.dc ?? DEFAULT_SURFACE_DC
        const save = rollSave({ target: mover, ability: "dex", dc, d20: args.d20, roll: args.roll, characters, magical: false })
        saves.push(save)
        let next = markSurfaceTouched(mover, surface.id, surface.by ?? surface.id)
        if (!save.success) {
          const proned = withCondition(next, { id: "prone", span: "turn" }, { acted: true, present: characters })
          next = proned.character
          if (proned.given) conditions.push({ target: mover.id, condition: "prone" })
          facts.push(
            `${mover.name} slips on ${surface.label}, fails the DC ${dc} DEX save (${save.total}), and falls Prone!`
          )
        } else {
          facts.push(
            `${mover.name} keeps their balance on ${surface.label} (DC ${dc} DEX save: ${save.total}).`
          )
        }
        characters = characters.map((c) => (c.id === next.id ? next : c))
      }
      continue
    }

    if (surface.kind === "fire") {
      if (entered && !touchedSurface(mover, surface.id)) {
        const dc = surface.dc ?? DEFAULT_SURFACE_DC
        characters = applySaveDamage({
          characters,
          victimId: mover.id,
          dice: surface.damageDice ?? DEFAULT_FIRE_DICE,
          damageType: "fire",
          dc,
          ability: "dex",
          halfOnSuccess: true,
          ignitesOnFail: true,
          actorId: surface.by ?? surface.id,
          floor: args.floor,
          d20: args.d20,
          roll: args.roll,
          rules: args.rules,
          sourceLabel: surface.label,
          saves,
          harm,
          conditions,
          facts,
        })
        const after = getMover()
        if (after) characters = characters.map((c) => (c.id === after.id ? markSurfaceTouched(after, surface.id, surface.by ?? surface.id) : c))
      }
      continue
    }

    if (surface.kind === "acid") {
      if (entered && !touchedSurface(mover, surface.id)) {
        const dc = surface.dc ?? DEFAULT_SURFACE_DC
        characters = applySaveDamage({
          characters,
          victimId: mover.id,
          dice: surface.damageDice ?? DEFAULT_ACID_DICE,
          damageType: "acid",
          dc,
          ability: "dex",
          halfOnSuccess: true,
          actorId: surface.by ?? surface.id,
          floor: args.floor,
          d20: args.d20,
          roll: args.roll,
          rules: args.rules,
          sourceLabel: surface.label,
          saves,
          harm,
          conditions,
          facts,
        })
        const after = getMover()
        if (after) characters = characters.map((c) => (c.id === after.id ? markSurfaceTouched(after, surface.id, surface.by ?? surface.id) : c))
      }
      continue
    }

    if (surface.kind === "water") {
      if (isBurning(mover)) {
        const out = extinguish(mover, "water")
        if (out.extinguished) {
          characters = characters.map((c) => (c.id === mover.id ? out.character : c))
          if (out.fact) facts.push(out.fact)
        }
      }
    }
  }

  // Also extinguish Burning if stepping into unfrozen floor.water
  const moverAfter = getMover()
  if (moverAfter && isBurning(moverAfter) && args.floor?.water && inWater(args.floor.water, args.to)) {
    const iceShapes = frozenWaterShapes(liveSurfaces)
    if (!iceShapes.some((ice) => inSolid(ice, args.to))) {
      const out = extinguish(moverAfter, "water")
      if (out.extinguished) {
        characters = characters.map((c) => (c.id === moverAfter.id ? out.character : c))
        if (out.fact) facts.push(out.fact)
      }
    }
  }

  return { characters, state, saves, harm, conditions, facts }
}

/**
 * Resolve end-of-round hazard damage for creatures standing inside non-spell `fire` or `acid` surfaces,
 * ignite flammable surfaces beneath Burning creatures, and tick down `roundsLeft` on timed dynamic surfaces.
 */
export function resolveSurfacesAtRoundEnd<T extends SurfaceActor>(args: {
  characters: readonly T[]
  floor?: Floor
  state?: Partial<HazardRuntimeState>
  encounterId?: string
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): SurfaceMoveResult<T> {
  let state = normalizeHazardState(args.state)
  let characters = [...args.characters]
  const saves: SaveRoll[] = []
  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const facts: string[] = []

  // Burning creatures standing in flammable or icy surfaces trigger a fire reaction
  for (const actor of [...characters]) {
    if (isDead(actor) || hasFled(actor) || !actor.position || !isBurning(actor)) continue
    const surfacesNow = activeSurfaces({ floor: args.floor, characters, state, encounterId: args.encounterId })
    if (surfacesNow.some((s) => (FLAMMABLE_KINDS.has(s.kind) || s.kind === "ice") && pointInSurface(s.shape, actor.position))) {
      const reacted = triggerSurfaceReaction({
        encounterId: args.encounterId,
        element: "fire",
        area: { kind: "circle", x: actor.position.x, y: actor.position.y, radius: 2.5 },
        by: actor.id,
        characters,
        floor: args.floor,
        state,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      characters = reacted.characters
      state = reacted.state
      saves.push(...reacted.saves)
      harm.push(...reacted.harm)
      conditions.push(...reacted.conditions)
      facts.push(...reacted.facts)
      // Mark newly created fire surfaces as already touched by flared actors so they aren't double-damaged at round end.
      const createdIds = reacted.reactions.flatMap((r) => r.createdIds)
      const affected = new Set(reacted.reactions.flatMap((r) => r.affectedActors))
      if (createdIds.length > 0 && affected.size > 0) {
        characters = characters.map((c) => {
          if (!affected.has(c.id)) return c
          let marked = c
          for (const cid of createdIds) marked = markSurfaceTouched(marked, cid, actor.id)
          return marked
        })
      }
    }
  }

  const surfaces = activeSurfaces({
    floor: args.floor,
    characters,
    state,
    encounterId: args.encounterId,
  }).filter((s) => s.source !== "spell")

  for (const surface of surfaces) {
    if (surface.kind !== "fire" && surface.kind !== "acid") continue
    const dc = surface.dc ?? DEFAULT_SURFACE_DC
    for (const actor of [...characters]) {
      const live = characters.find((c) => c.id === actor.id)
      if (!live || isDead(live) || hasFled(live) || !pointInSurface(surface.shape, live.position)) continue
      if (touchedSurface(live, surface.id)) continue
      characters = applySaveDamage({
        characters,
        victimId: live.id,
        dice: surface.damageDice ?? (surface.kind === "fire" ? DEFAULT_FIRE_DICE : DEFAULT_ACID_DICE),
        damageType: surface.kind,
        dc,
        ability: "dex",
        halfOnSuccess: true,
        ignitesOnFail: surface.kind === "fire",
        actorId: surface.by ?? surface.id,
        floor: args.floor,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
        sourceLabel: surface.label,
        saves,
        harm,
        conditions,
        facts,
      })
    }
  }

  // Tick down timed dynamic surfaces in this encounter
  if (state.surfaces?.length) {
    const kept: SurfaceRegion[] = []
    for (const s of state.surfaces) {
      if (args.encounterId && s.encounterId && s.encounterId !== args.encounterId) {
        kept.push(s)
        continue
      }
      if (s.roundsLeft === undefined) {
        kept.push(s)
        continue
      }
      const nextRounds = s.roundsLeft - 1
      if (nextRounds > 0) {
        kept.push({ ...s, roundsLeft: nextRounds })
      } else {
        facts.push(`The ${s.label} dissipates.`)
      }
    }
    state = writeSurfaces(state, kept)
  }

  return { characters, state, saves, harm, conditions, facts }
}

// ── Prompt Wording for Ground Hazards & Reactive Surfaces ────────────────────

const SURFACE_EFFECT_HINT: Record<SurfaceKind, string> = {
  fire: "fire hazard (burns on entry/end of turn)",
  ice: "icy difficult terrain (DEX save on entry/Dash or fall Prone)",
  rubble: "rubble difficult terrain",
  oil: "flammable oil slick",
  grease: "flammable slippery grease",
  web: "flammable difficult terrain web",
  water: "water puddle (conducts lightning, douses fire)",
  steam: "obscuring steam cloud",
  acid: "caustic acid pool",
}

function shapeCenter(shape: SurfaceShape): Point {
  return { x: shape.x, y: shape.y }
}

/**
 * Plain-English ground hazard & reactive surface lines for `standingWords`,
 * so the GM narrates real set geometry and active surfaces without inventing them.
 */
export function surfacePromptLines(
  floor: Floor | undefined,
  surfaces: readonly SurfaceRegion[],
  characters: readonly { name: string; position?: Point; dead?: true; fled?: true }[]
): string[] {
  const list = surfaces.length
    ? surfaces
    : (floor?.hazards ?? []).map((h) => surfaceFromSetHazard(h))
  if (!list.length) return []

  const living = characters.filter((c) => c.position && !c.dead && !hasFled(c))
  return list.map((s) => {
    const center = shapeCenter(s.shape)
    const inside = living.filter((c) => pointInSurface(s.shape, c.position)).map((c) => c.name)
    const nearby = living
      .filter((c) => c.position && !inside.includes(c.name))
      .map((c) => ({ name: c.name, feet: Math.round(between2D(center, c.position!)) }))
      .filter((n) => n.feet <= 30)
      .sort((a, b) => a.feet - b.feet)
      .slice(0, 3)
    const whoInside = inside.length ? ` (${inside.join(", ")} standing in it)` : ""
    const whoNear = !inside.length && nearby.length ? ` (${nearby.map((n) => `${n.feet} ft from ${n.name}`).join(", ")})` : ""
    const timer = s.roundsLeft !== undefined ? `, ${s.roundsLeft} ${s.roundsLeft === 1 ? "round" : "rounds"} left` : ""
    return `- ${s.label}: ${SURFACE_EFFECT_HINT[s.kind]}${timer}${whoInside}${whoNear}.`
  })
}
