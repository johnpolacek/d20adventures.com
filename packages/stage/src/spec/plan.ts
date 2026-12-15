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
  z.object({ kind: z.literal("rect"), x: z.number(), z: z.number(), hw: z.number(), hd: z.number(), ry: z.number(), top: z.number().optional(), height: z.number().optional() }).strict(),
  z.object({ kind: z.literal("circle"), x: z.number(), z: z.number(), r: z.number(), height: z.number().optional() }).strict(),
])
export type Solid = z.infer<typeof solidSchema>

// `obscured` is a place where whoever stands in it is hard to see at all: thick ferns, a reed bed.
export const placeSchema = z.object({ id: z.string(), label: z.string(), x: z.number(), z: z.number(), obscured: z.literal(true).optional() }).strict()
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

// A set: what is solid, its doorways as a point just inside and one just outside, its labelled marks, its water
// when it has any to swim in, and its static ground hazards (fire, ice, rubble).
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
    hazards: z.array(setHazardSchema).optional(),
    levels: z.array(floorLevelSchema).optional(),
    connectors: z.array(levelConnectorSchema).optional(),
  })
  .strict()
export type SetPlan = z.infer<typeof setPlanSchema>

// `raised` is a cast member's height above the ground when it starts standing on something (a roof, a balcony).
export const planCastSchema = z.object({ id: z.string(), name: z.string(), x: z.number(), z: z.number(), raised: z.number().optional() }).strict()
export type PlanCast = z.infer<typeof planCastSchema>

// A party slot: the cast member whose place a hero takes, and where it stands. A premade hero keeps its own slot.
export const partySlotSchema = z.object({ id: z.string(), x: z.number(), z: z.number() }).strict()
export type PartySlot = z.infer<typeof partySlotSchema>

// An encounter on its set: where each of the cast starts, the party's slots in order, and spare spots for heroes beyond
// them.
export const encounterPlanSchema = z
  .object({
    encounterId: z.string(),
    set: z.string(),
    location: z.string(),
    where: z.string(),
    cast: z.array(planCastSchema),
    party: z.array(partySlotSchema),
    spare: z.array(pointSchema),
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
    hazards: z.array(setHazardSchema).optional(),
    levels: z.array(floorLevelSchema).optional(),
    connectors: z.array(levelConnectorSchema).optional(),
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
    ...(set.hazards?.length ? { hazards: set.hazards } : {}),
    ...(set.levels?.length ? { levels: set.levels } : {}),
    ...(set.connectors?.length ? { connectors: set.connectors } : {}),
  })
}
