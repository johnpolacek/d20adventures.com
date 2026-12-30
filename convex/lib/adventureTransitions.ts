import { v } from "convex/values"
import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"
import {
  adventureClockValidator,
  crimeRuntimeStateValidator,
  hazardRuntimeStateValidator,
  knowledgeValidator,
  merchantsStateValidator,
  partyPackValidator,
  splitPartyValidator,
  storyValidator,
  worldObjectsStateValidator,
  worldStateValidator,
} from "../story"

export type AdventureStatus = "waitingForPlayers" | "active" | "completed"

export const ALLOWED_ADVENTURE_TRANSITIONS: Record<AdventureStatus, readonly AdventureStatus[]> = {
  waitingForPlayers: ["active"],
  active: ["active", "completed"],
  completed: [],
}

export function assertAdventureTransition(current: AdventureStatus | undefined, next: AdventureStatus): void {
  // Legacy adventures created before status was stored behave as active.
  const from: AdventureStatus = current ?? "active"
  if (from === next && from !== "completed") return
  if (!ALLOWED_ADVENTURE_TRANSITIONS[from].includes(next)) {
    throw new Error(`Invalid adventure status transition: ${from} -> ${next}`)
  }
}

export const hasEnded = (adventure: Pick<Doc<"adventures">, "status" | "endedAt">): boolean => adventure.status === "completed" || adventure.endedAt !== undefined

export function assertAdventureActiveForAdvance(adventure: Pick<Doc<"adventures">, "status" | "endedAt">): void {
  if (hasEnded(adventure)) {
    throw new Error("This adventure has already ended")
  }
}

/**
 * A turn is written only while it is the adventure's current turn, so a beat that outlived its round never lands in a
 * turn the game has left. Once the adventure has ended, its last turn takes only heroes' own changes (`sheetsOnly`),
 * such as the level a finished adventure owes them, and no more story.
 */
export async function assertCurrentTurn(ctx: MutationCtx, turn: Pick<Doc<"turns">, "_id" | "adventureId">, opts: { sheetsOnly?: boolean } = {}): Promise<void> {
  const adventure = await ctx.db.get(turn.adventureId)
  if (!adventure) throw new Error("Adventure not found")
  if (adventure.currentTurnId !== turn._id) throw new Error("Stale turn: not the adventure's current turn")
  if (!opts.sheetsOnly) assertAdventureActiveForAdvance(adventure)
}

export const contentRefValidator = v.object({
  source: v.union(v.literal("published"), v.literal("preview")),
  settingId: v.string(),
  planId: v.string(),
  contentVersion: v.optional(v.string()),
  contentHash: v.optional(v.string()),
  versionId: v.optional(v.string()),
  previewDraftId: v.optional(v.string()),
  schemaVersion: v.string(),
})

export const generatedByValidator = v.object({
  model: v.optional(v.string()),
  promptVersion: v.optional(v.string()),
  contextHash: v.optional(v.string()),
})

export const encounterModeValidator = v.union(v.literal("exploration"), v.literal("combat"))

export const hotspotValidator = v.object({
  id: v.string(),
  kind: v.union(v.literal("prop"), v.literal("exit"), v.literal("place")),
  label: v.string(),
  prompt: v.string(),
  note: v.optional(v.string()),
  to: v.optional(v.string()),
  at: v.optional(v.array(v.number())),
  radius: v.optional(v.number()),
  height: v.optional(v.number()),
})

export const createTurnArgs = {
  adventureId: v.id("adventures"),
  encounterId: v.string(),
  title: v.string(),
  story: storyValidator,
  characters: v.array(v.any()),
  order: v.number(),
  mode: v.optional(encounterModeValidator),
  hotspots: v.optional(v.array(hotspotValidator)),
  isFinalEncounter: v.optional(v.boolean()),
  adventurePatch: v.optional(v.any()),
  transition: v.optional(v.any()),
  generatedBy: v.optional(generatedByValidator),
}

export const adventurePatchValidator = v.object({
  currentTurnId: v.optional(v.id("turns")),
  currentEncounterId: v.optional(v.string()),
  contentRef: v.optional(contentRefValidator),
  voiceAssignments: v.optional(v.array(v.object({ characterId: v.string(), voice: v.string() }))),
  adventureSummaryMarkdown: v.optional(v.string()),
  discoveries: v.optional(v.array(v.any())),
  entityUpdates: v.optional(v.array(v.any())),
  openThreads: v.optional(v.array(v.any())),
  resolvedThreadIds: v.optional(v.array(v.string())),
  updatedAt: v.optional(v.number()),
  endedAt: v.optional(v.number()),
  status: v.optional(v.union(v.literal("waitingForPlayers"), v.literal("active"), v.literal("completed"))),
  partyPack: v.optional(partyPackValidator),
  merchants: v.optional(merchantsStateValidator),
  hazards: v.optional(hazardRuntimeStateValidator),
  crime: v.optional(crimeRuntimeStateValidator),
  clock: v.optional(adventureClockValidator),
  worldObjects: v.optional(worldObjectsStateValidator),
  splitParty: v.optional(splitPartyValidator),
  worldState: v.optional(worldStateValidator),
  arrivals: v.optional(v.record(v.string(), v.string())),
  // The names a hosted party already knows as it goes on to an adventure of strangers (lib/wiki-adventures/start.ts).
  knowledge: v.optional(knowledgeValidator),
  honour: v.optional(
    v.object({
      failed: v.optional(v.boolean()),
      failedAt: v.optional(v.number()),
      failedEncounterId: v.optional(v.string()),
      failedTurnOrder: v.optional(v.number()),
    })
  ),
})

export async function insertTurn(
  ctx: MutationCtx,
  args: {
    adventureId: Id<"adventures">
    encounterId: string
    title: string
    story: Doc<"turns">["story"]
    characters: Doc<"turns">["characters"]
    order: number
    mode?: Doc<"turns">["mode"]
    hotspots?: Doc<"turns">["hotspots"]
    isFinalEncounter?: boolean
    adventurePatch?: unknown
    transition?: unknown
    generatedBy?: Doc<"turns">["generatedBy"]
  },
  options: { activateAdventure: boolean }
): Promise<Id<"turns">> {
  const adventure = await ctx.db.get(args.adventureId)
  if (!adventure) throw new Error("Adventure not found")
  assertAdventureActiveForAdvance(adventure)

  const existing = await ctx.db
    .query("turns")
    .withIndex("by_adventure_order", (q) => q.eq("adventureId", args.adventureId).eq("order", args.order))
    .first()
  if (existing) {
    throw new Error(`A turn with order ${args.order} already exists for this adventure.`)
  }

  const now = Date.now()
  const turnId = await ctx.db.insert("turns", {
    adventureId: args.adventureId,
    encounterId: args.encounterId,
    title: args.title,
    story: args.story,
    characters: args.characters,
    order: args.order,
    ...(args.mode ? { mode: args.mode } : {}),
    ...(args.hotspots?.length ? { hotspots: args.hotspots } : {}),
    isFinalEncounter: args.isFinalEncounter,
    adventurePatch: args.adventurePatch,
    transition: args.transition,
    generatedBy: args.generatedBy,
    createdAt: now,
    updatedAt: now,
  })

  if (options.activateAdventure) {
    assertAdventureTransition(adventure.status, "active")
    await ctx.db.patch(args.adventureId, {
      currentTurnId: turnId,
      currentEncounterId: args.encounterId,
      status: "active",
      updatedAt: now,
    })
  }
  return turnId
}

// What still changes once an adventure has ended: the voices its last pages are read in.
const AFTER_THE_END = new Set(["voiceAssignments", "updatedAt"])

/**
 * Patches an adventure while it is on. Once it has ended its record is closed, so a beat that lands late never moves its
 * turn, its pack or its world. A patch that ends it sets both `status` and `endedAt`, whichever it was given.
 */
export async function applyAdventurePatch(
  ctx: MutationCtx,
  adventureId: Id<"adventures">,
  patch: Partial<Doc<"adventures">>
): Promise<true> {
  const adventure = await ctx.db.get(adventureId)
  if (!adventure) throw new Error("Adventure not found")
  if (patch.status !== undefined) assertAdventureTransition(adventure.status, patch.status)
  if (Object.entries(patch).some(([key, value]) => value !== undefined && !AFTER_THE_END.has(key))) assertAdventureActiveForAdvance(adventure)
  const ends = patch.status === "completed" || patch.endedAt !== undefined
  if (ends) assertAdventureTransition(adventure.status, "completed")
  await ctx.db.patch(adventureId, ends ? { ...patch, status: "completed", endedAt: patch.endedAt ?? Date.now() } : patch)
  return true
}
