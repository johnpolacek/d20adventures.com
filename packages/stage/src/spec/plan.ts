import { z } from "zod"

// An encounter's floor plan: its set seen from above, in the set's own units (metres, x and z as authored), and where
// its cast starts. Generated from the 3D set and staging by `scripts/stage-plans.ts` and committed, so the rules engine
// and the website read it with no three.js, no DOM and no GPU. This file imports nothing but zod.

export const pointSchema = z.object({ x: z.number(), z: z.number() }).strict()
export type Point = z.infer<typeof pointSchema>

// Something solid on the floor, as the set build's footprints: a rotated rectangle (`hw` and `hd` are half its width and
// depth, `ry` its yaw in radians) or a circle. `top`, when given, is the world height of something low that can be seen
// over: a camera reads it, and a rectangle without one, and every circle, blocks its view. `height` is how high the thing
// stands above the ground it is on, for judging cover; none is unknown.
export const solidSchema = z.discriminatedUnion("kind", [
  z
    .object({
      id: z.string().optional(),
      kind: z.literal("rect"),
      x: z.number(),
      z: z.number(),
      hw: z.number(),
      hd: z.number(),
      ry: z.number(),
      top: z.number().optional(),
      height: z.number().optional(),
      illusory: z.literal(true).optional(),
      climbable: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      id: z.string().optional(),
      kind: z.literal("circle"),
      x: z.number(),
      z: z.number(),
      r: z.number(),
      height: z.number().optional(),
      illusory: z.literal(true).optional(),
      climbable: z.boolean().optional(),
    })
    .strict(),
])
export type Solid = z.infer<typeof solidSchema>

// `obscured` is a place where whoever stands in it is hard to see at all: thick ferns, a reed bed. `raised` is its height
// in metres when it is up on a level, such as a parapet: without it, the place is the ground under that level.
export const placeSchema = z.object({ id: z.string(), label: z.string(), x: z.number(), z: z.number(), raised: z.number().optional(), obscured: z.literal(true).optional() }).strict()
export type Place = z.infer<typeof placeSchema>

// Water deep enough to swim in, as rings of points in metres read by the even-odd rule: a ring inside another is dry land
// in it, an island or a pier's boards. Water with something to stand on over it, or too shallow to swim, is left out.
export const waterSchema = z.array(z.array(pointSchema).min(3))
export type Water = z.infer<typeof waterSchema>

// Static ground hazards extracted from 3D set props (hearths, braziers, frost patches, fallen stone rubble, wreckage),
// in metres: a rotated rectangle (`hw`, `hd`, `ry`) or a circle (`r`).
export const setHazardKindSchema = z.enum(["fire", "ice", "rubble"])
export type SetHazardKind = z.infer<typeof setHazardKindSchema>

export const setHazardSchema = z.discriminatedUnion("shape", [
  z.object({ id: z.string(), kind: setHazardKindSchema, label: z.string(), shape: z.literal("rect"), x: z.number(), z: z.number(), hw: z.number(), hd: z.number(), ry: z.number() }).strict(),
  z.object({ id: z.string(), kind: setHazardKindSchema, label: z.string(), shape: z.literal("circle"), x: z.number(), z: z.number(), r: z.number() }).strict(),
])
export type SetHazard = z.infer<typeof setHazardSchema>

// Elevated walkable floor surface (balcony, gallery, loft, upper landing, roof) in metres.
export const floorLevelSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    elevation: z.number().positive(),
    polygon: z.array(pointSchema).min(3),
    dropEdge: z.literal(true).optional(),
  })
  .strict()
export type FloorLevel = z.infer<typeof floorLevelSchema>

// Vertical connector between floor levels (stairs, ladder, ramp) in metres.
export const levelConnectorSchema = z
  .object({
    id: z.string(),
    kind: z.enum(["stairs", "ladder", "ramp"]),
    from: z.object({ x: z.number(), z: z.number(), y: z.number() }).strict(),
    to: z.object({ x: z.number(), z: z.number(), y: z.number() }).strict(),
  })
  .strict()
export type LevelConnector = z.infer<typeof levelConnectorSchema>

export const point3Schema = z.object({ x: z.number(), z: z.number(), y: z.number().optional() }).strict()
export type Point3 = z.infer<typeof point3Schema>

export const traversalKindSchema = z.enum([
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
])
export type TraversalKind = z.infer<typeof traversalKindSchema>

export const traversalMethodSchema = z.enum([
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
])
export type TraversalMethod = z.infer<typeof traversalMethodSchema>

export const traversalCostSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("distance") }).strict(),
  z.object({ kind: z.literal("climb") }).strict(),
  z.object({ kind: z.literal("swim") }).strict(),
  z.object({ kind: z.literal("difficult") }).strict(),
  z.object({ kind: z.literal("crawl") }).strict(),
  z.object({ kind: z.literal("jump") }).strict(),
  z.object({ kind: z.literal("flat"), metres: z.number().nonnegative().optional(), feet: z.number().nonnegative().optional() }).strict(),
  z.object({ kind: z.literal("all-movement") }).strict(),
  z.object({ kind: z.literal("half-movement") }).strict(),
])
export type TraversalCost = z.infer<typeof traversalCostSchema>

export const traversalCheckSchema = z
  .object({
    skill: z.enum(["athletics", "acrobatics", "stealth", "sleight-of-hand", "str", "dex"]),
    dc: z.number().int().min(5).max(30),
    onlyWhen: z.enum(["always", "no-climb-speed", "no-swim-speed", "squeezing", "hurried"]).optional(),
  })
  .strict()
export type TraversalCheck = z.infer<typeof traversalCheckSchema>

export const traversalFailSchema = z
  .object({
    stopBefore: z.boolean().optional(),
    prone: z.boolean().optional(),
    fallMetres: z.number().nonnegative().optional(),
    fallFeet: z.number().nonnegative().optional(),
    intoWater: z.boolean().optional(),
    harmDice: z.string().optional(),
    harmType: z.string().optional(),
    note: z.string().optional(),
  })
  .strict()

export const traversalStateSchema = z.enum(["open", "closed", "locked", "barred", "blocked", "broken", "hidden", "removed"])
export type TraversalState = z.infer<typeof traversalStateSchema>

export const traversalSizeSchema = z.enum(["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"])

// Reusable traversal connection between two valid standable positions on opposite sides of an obstacle or elevation change, in metres.
export const traversalLinkSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    kind: traversalKindSchema,
    from: point3Schema,
    to: point3Schema,
    bidirectional: z.boolean().optional(),
    height: z.number().nonnegative().optional(),
    width: z.number().positive().optional(),
    depth: z.number().nonnegative().optional(),
    clearance: z.number().positive().optional(),
    maxSize: traversalSizeSchema.optional(),
    methods: z.array(traversalMethodSchema).min(1),
    cost: traversalCostSchema.optional(),
    actionCost: z.enum(["none", "action", "bonus", "free-object"]).optional(),
    requiresAbility: z.array(z.enum(["climb-speed", "swim-speed", "fly", "teleport"])).optional(),
    requiresItem: z.string().optional(),
    check: traversalCheckSchema.nullable().optional(),
    onFail: traversalFailSchema.optional(),
    state: traversalStateSchema.optional(),
    lockId: z.string().optional(),
    propId: z.string().optional(),
    secretId: z.string().optional(),
    flag: z.string().optional(),
    absentWhenFlag: z.string().optional(),
    guardBlockable: z.boolean().optional(),
    cover: z.enum(["none", "half", "three-quarters", "total"]).optional(),
    blocksSightWhenClosed: z.boolean().optional(),
    animation: z.enum(["walk", "climb", "vault", "jump", "drop", "crawl", "squeeze", "swim", "fly", "door"]).optional(),
    source: z.enum(["geometry", "authored", "adjudicated"]).optional(),
    note: z.string().optional(),
  })
  .strict()
export type PlanTraversalLink = z.infer<typeof traversalLinkSchema>

// Drop-off / ledge / pit / rail-over-water zone in metres.
export const planDropSchema = z
  .object({
    id: z.string().optional(),
    shape: solidSchema,
    height: z.number().positive(),
    water: z.boolean().optional(),
    label: z.string().optional(),
  })
  .strict()
export type PlanDrop = z.infer<typeof planDropSchema>

// A boat that may cast off: what it is called, its outline on the water, the water as it lies without it, and a unit step
// downstream and out from its berth. The engine moves everything outside the outline once it is adrift (gm-core
// `sheet/drift.ts`), and the stage does too (src/bank.ts).
export const vesselSchema = z.object({ name: z.string(), outline: z.array(pointSchema).min(3), water: waterSchema, down: pointSchema, out: pointSchema }).strict()
export type Vessel = z.infer<typeof vesselSchema>

// A set: what is solid, its doorways as a point just inside and one just outside, its labelled marks, its water
// when it has any to swim in, its static ground hazards (fire, ice, rubble), elevated levels, vertical connectors,
// traversable links (windows, railings, ropes, crawlspaces, gaps, doors), and drop-offs.
export const setPlanSchema = z
  .object({
    id: z.string(),
    /** Another set that shares this exact physical floor and coordinates (e.g. a pier after the boat casts off). */
    sameAs: z.string().optional(),
    title: z.string(),
    solids: z.array(solidSchema),
    doors: z.array(z.tuple([pointSchema, pointSchema])),
    places: z.array(placeSchema),
    water: waterSchema.optional(),
    waterDepth: z.number().positive().optional(),
    hazards: z.array(setHazardSchema).optional(),
    levels: z.array(floorLevelSchema).optional(),
    connectors: z.array(levelConnectorSchema).optional(),
    links: z.array(traversalLinkSchema).optional(),
    drops: z.array(planDropSchema).optional(),
    vessel: vesselSchema.optional(),
  })
  .strict()
export type SetPlan = z.infer<typeof setPlanSchema>

// `raised` is a cast member's height above the ground when it starts standing on something (a roof, a balcony). One
// `seated` keeps their seat until they leave it of their own accord.
export const planCastSchema = z.object({ id: z.string(), name: z.string(), x: z.number(), z: z.number(), raised: z.number().optional(), seated: z.literal(true).optional() }).strict()
export type PlanCast = z.infer<typeof planCastSchema>

// A party slot: the cast member whose place a hero takes, and where it stands. A premade hero keeps its own slot.
export const partySlotSchema = z.object({ id: z.string(), x: z.number(), z: z.number(), raised: z.number().optional() }).strict()
export type PartySlot = z.infer<typeof partySlotSchema>

// An encounter on its set: where each of the cast starts, the party's slots in order, and spare spots for heroes beyond
// them. `rules` are the encounter's authored rules on its ways across (its `traversal:`) and `lighting` its light, so a
// page can work out a move as the engine will (gm-core `playersWays` leaves out what is secret).
export const encounterPlanSchema = z
  .object({
    encounterId: z.string(),
    set: z.string(),
    location: z.string(),
    where: z.string(),
    cast: z.array(planCastSchema),
    party: z.array(partySlotSchema),
    spare: z.array(pointSchema),
    lighting: z.string().optional(),
    rules: z.array(z.record(z.string(), z.unknown())).optional(),
  })
  .strict()
export type EncounterPlan = z.infer<typeof encounterPlanSchema>

// The two joined: what a reader is handed.
export const floorPlanSchema = encounterPlanSchema
  .extend({
    sameAs: z.string().optional(),
    title: z.string(),
    solids: setPlanSchema.shape.solids,
    doors: setPlanSchema.shape.doors,
    places: setPlanSchema.shape.places,
    water: waterSchema.optional(),
    waterDepth: z.number().positive().optional(),
    hazards: z.array(setHazardSchema).optional(),
    levels: z.array(floorLevelSchema).optional(),
    connectors: z.array(levelConnectorSchema).optional(),
    links: z.array(traversalLinkSchema).optional(),
    drops: z.array(planDropSchema).optional(),
    vessel: vesselSchema.optional(),
  })
  .strict()
export type FloorPlan = z.infer<typeof floorPlanSchema>

export const parseSetPlan = (input: unknown): SetPlan => setPlanSchema.parse(input)
export const parseEncounterPlan = (input: unknown): EncounterPlan => encounterPlanSchema.parse(input)
export const parseFloorPlan = (input: unknown): FloorPlan => floorPlanSchema.parse(input)

// An encounter and its set as one plan. The set must be the one the encounter names.
export function joinPlan(encounter: EncounterPlan, set: SetPlan): FloorPlan {
  if (encounter.set !== set.id) throw new Error(`floor plan ${encounter.encounterId} is on set ${encounter.set}, not ${set.id}`)
  return parseFloorPlan({
    ...encounter,
    ...(set.sameAs ? { sameAs: set.sameAs } : {}),
    title: set.title,
    solids: set.solids,
    doors: set.doors,
    places: set.places,
    ...(set.water ? { water: set.water } : {}),
    ...(set.waterDepth !== undefined ? { waterDepth: set.waterDepth } : {}),
    ...(set.hazards?.length ? { hazards: set.hazards } : {}),
    ...(set.levels?.length ? { levels: set.levels } : {}),
    ...(set.connectors?.length ? { connectors: set.connectors } : {}),
    ...(set.links?.length ? { links: set.links } : {}),
    ...(set.drops?.length ? { drops: set.drops } : {}),
    ...(set.vessel ? { vessel: set.vessel } : {}),
  })
}
