import { z } from "zod"

/**
 * Pure, Convex-safe (ES2021, zero @d20/srd imports) schemas and types for environmental traversal.
 *
 * Shared across:
 * - `packages/gm-core` rules engine (`space.ts`, `traversal.ts`, `traversal-solver.ts`, `traversal-preview.ts`, `traversal-adjudication.ts`)
 * - Encounter authoring frontmatter (`wiki-adventures/types.ts`)
 * - Persistent dynamic world objects (`world-objects.ts`) and Story `MoveBeat` segments (`beats.ts`)
 */

export const TRAVERSAL_KINDS = [
  "door",
  "gate",
  "window",
  "railing",
  "barricade",
  "ladder",
  "rope",
  "stairs",
  "ramp",
  "furniture",
  "crawlspace",
  "ledge",
  "gap",
  "water-edge",
  "secret",
  "improvised",
] as const
export const traversalKindSchema = z.enum(TRAVERSAL_KINDS)
export type TraversalKind = z.infer<typeof traversalKindSchema>

export const TRAVERSAL_METHODS = [
  "walk",
  "climb",
  "vault",
  "jump",
  "drop",
  "crawl",
  "squeeze",
  "swim",
  "open",
  "break",
  "fly",
  "teleport",
] as const
export const traversalMethodSchema = z.enum(TRAVERSAL_METHODS)
export type TraversalMethod = z.infer<typeof traversalMethodSchema>

export const TRAVERSAL_STATES = [
  "open",
  "closed",
  "locked",
  "barred",
  "blocked",
  "broken",
  "hidden",
  "removed",
] as const
export const traversalStateSchema = z.enum(TRAVERSAL_STATES)
export type TraversalDynamicState = z.infer<typeof traversalStateSchema>

export const TRAVERSAL_ANIMATIONS = [
  "walk",
  "climb",
  "vault",
  "jump",
  "drop",
  "crawl",
  "squeeze",
  "swim",
  "fly",
  "door",
] as const
export const traversalAnimationSchema = z.enum(TRAVERSAL_ANIMATIONS)
export type TraversalAnimation = z.infer<typeof traversalAnimationSchema>

export const TRAVERSAL_CHECK_SKILLS = [
  "athletics",
  "acrobatics",
  "stealth",
  "sleight-of-hand",
  "str",
  "dex",
] as const
export const traversalCheckSkillSchema = z.enum(TRAVERSAL_CHECK_SKILLS)
export type TraversalCheckSkill = z.infer<typeof traversalCheckSkillSchema>

export const TRAVERSAL_SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"] as const
export const traversalSizeSchema = z.enum(TRAVERSAL_SIZES)
export type TraversalSize = z.infer<typeof traversalSizeSchema>

export const traversalPointSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number().optional(),
})
export type TraversalPoint = z.infer<typeof traversalPointSchema>

export const traversalCostSpecSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("distance") }),
  z.object({ kind: z.literal("climb") }),
  z.object({ kind: z.literal("swim") }),
  z.object({ kind: z.literal("difficult") }),
  z.object({ kind: z.literal("crawl") }),
  z.object({ kind: z.literal("jump") }),
  z.object({ kind: z.literal("flat"), feet: z.number().nonnegative() }),
  z.object({ kind: z.literal("all-movement") }),
  z.object({ kind: z.literal("half-movement") }),
])
export type TraversalCostSpec = z.infer<typeof traversalCostSpecSchema>

export const traversalCheckSpecSchema = z.object({
  skill: traversalCheckSkillSchema,
  dc: z.number().int().min(5).max(30),
  onlyWhen: z.enum(["always", "no-climb-speed", "no-swim-speed", "squeezing", "hurried"]).optional(),
})
export type TraversalCheckSpec = z.infer<typeof traversalCheckSpecSchema>

export const traversalFailSpecSchema = z.object({
  stopBefore: z.boolean().optional(),
  prone: z.boolean().optional(),
  fallFeet: z.number().nonnegative().optional(),
  intoWater: z.boolean().optional(),
  harmDice: z.string().max(24).optional(),
  harmType: z.string().max(24).optional(),
  note: z.string().max(240).optional(),
})
export type TraversalFailSpec = z.infer<typeof traversalFailSpecSchema>

export const traversalLinkSchema = z.object({
  id: z.string().min(1).max(120),
  label: z.string().min(1).max(140),
  kind: traversalKindSchema,
  from: traversalPointSchema,
  to: traversalPointSchema,
  bidirectional: z.boolean().optional(),
  // Physical geometry in feet
  height: z.number().nonnegative().optional(),
  width: z.number().positive().optional(),
  depth: z.number().nonnegative().optional(),
  clearance: z.number().positive().optional(),
  maxSize: traversalSizeSchema.optional(),
  // Mechanical rules
  methods: z.array(traversalMethodSchema).min(1),
  cost: traversalCostSpecSchema,
  actionCost: z.enum(["none", "action", "bonus", "free-object"]).optional(),
  requiresAbility: z.array(z.enum(["climb-speed", "swim-speed", "fly", "teleport"])).optional(),
  requiresItem: z.string().min(1).max(80).optional(),
  check: traversalCheckSpecSchema.optional(),
  onFail: traversalFailSpecSchema.optional(),
  // Dynamic state & bindings
  state: traversalStateSchema,
  lockId: z.string().min(1).max(80).optional(),
  propId: z.string().min(1).max(80).optional(),
  secretId: z.string().min(1).max(80).optional(),
  flag: z.string().min(1).max(80).optional(),
  absentWhenFlag: z.string().min(1).max(80).optional(),
  guardBlockable: z.boolean().optional(),
  // Visibility, cover & animation
  cover: z.enum(["none", "half", "three-quarters", "total"]).optional(),
  blocksSightWhenClosed: z.boolean().optional(),
  /** A creature shoved at this opening goes out through it when water lies beyond. The words finish “pushed out through it”. */
  shoveThrough: z.string().min(1).max(140).optional(),
  animation: traversalAnimationSchema.optional(),
  source: z.enum(["geometry", "authored", "adjudicated"]).optional(),
  note: z.string().max(320).optional(),
})
export type TraversalLink = z.infer<typeof traversalLinkSchema>

/**
 * Encounter-level authored traversal rule in adventure markdown frontmatter.
 * Can either override existing set links (matched by `linkId` or `matchKind`), bind them to
 * locks/props/secrets/flags/guards, or define a brand-new encounter-specific `TraversalLink`
 * (using coordinates in metres or feet, or naming existing places).
 */
export const encounterTraversalRuleSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  /** Override an existing SetPlan link by id. */
  linkId: z.string().min(1).max(120).optional(),
  /** Override all SetPlan links of this kind (e.g. "window" for Battle on the Boat). */
  matchKind: traversalKindSchema.optional(),
  label: z.string().min(1).max(140).optional(),
  kind: traversalKindSchema.optional(),
  /** Endpoints in metres (stage coordinates `{ x, z, y? }`, matching `hotspots` & `SetPlan`) or place ids. */
  from: z.union([z.string().min(1), z.object({ x: z.number(), z: z.number(), y: z.number().optional() })]).optional(),
  to: z.union([z.string().min(1), z.object({ x: z.number(), z: z.number(), y: z.number().optional() })]).optional(),
  bidirectional: z.boolean().optional(),
  height: z.number().nonnegative().optional(),
  width: z.number().positive().optional(),
  depth: z.number().nonnegative().optional(),
  clearance: z.number().positive().optional(),
  maxSize: traversalSizeSchema.optional(),
  methods: z.array(traversalMethodSchema).min(1).optional(),
  cost: traversalCostSpecSchema.optional(),
  actionCost: z.enum(["none", "action", "bonus", "free-object"]).optional(),
  requiresAbility: z.array(z.enum(["climb-speed", "swim-speed", "fly", "teleport"])).optional(),
  requiresItem: z.string().min(1).max(80).optional(),
  /** Pass `null` to explicitly clear a default check (e.g., open cabin window requiring no check). */
  check: traversalCheckSpecSchema.nullable().optional(),
  onFail: traversalFailSpecSchema.optional(),
  state: traversalStateSchema.optional(),
  lockId: z.string().min(1).max(80).optional(),
  propId: z.string().min(1).max(80).optional(),
  secretId: z.string().min(1).max(80).optional(),
  flag: z.string().min(1).max(80).optional(),
  absentWhenFlag: z.string().min(1).max(80).optional(),
  guardBlockable: z.boolean().optional(),
  cover: z.enum(["none", "half", "three-quarters", "total"]).optional(),
  blocksSightWhenClosed: z.boolean().optional(),
  /** A creature shoved at this opening goes out through it when water lies beyond. The words finish “pushed out through it”. */
  shoveThrough: z.string().min(1).max(140).optional(),
  animation: traversalAnimationSchema.optional(),
  note: z.string().max(320).optional(),
})
export type EncounterTraversalRule = z.infer<typeof encounterTraversalRuleSchema>

/**
 * Per-leg traversal metadata attached to `MoveBeat` so the 3D stage and replay
 * portray how each leg of the resolved path was crossed (walk, climb, vault, jump, drop, swim, crawl, fly).
 */
export const moveSegmentSchema = z.object({
  fromIndex: z.number().int().min(0),
  toIndex: z.number().int().min(1),
  method: traversalMethodSchema,
  linkId: z.string().min(1).max(120).optional(),
  animation: traversalAnimationSchema.optional(),
  peakZ: z.number().optional(),
})
export type MoveSegment = z.infer<typeof moveSegmentSchema>

export const ROUTE_INTENTS = ["explicit", "conditional", "flexible"] as const
export const routeIntentSchema = z.enum(ROUTE_INTENTS)
export type RouteIntent = z.infer<typeof routeIntentSchema>

export type RouteConstraint = {
  viaLinkId?: string
  viaKind?: TraversalKind
  method?: TraversalMethod
  routeIntent: RouteIntent
  allowDash?: boolean
  allowSwim?: boolean
}
