import { v } from "convex/values"
import { adventurePatchValidator, applyAdventurePatch, assertCurrentTurn, createTurnArgs, insertTurn } from "./lib/adventureTransitions"
import { answerPendingReaction, canAnswerReaction } from "../packages/gm-core/src/sheet/reaction-state"
import { mergeTurnFields } from "../packages/gm-core/src/story/merge-turn"
import type { Doc } from "./_generated/dataModel"
import { serverMutation } from "./serverSecret"
import { focusValidator, pendingReactionValidator, storyValidator } from "./story"

// Minimal mutation: create a new turn (caller patches the adventure separately)
export const createTurn = serverMutation({
  args: createTurnArgs,
  handler: async (ctx, args) => insertTurn(ctx, args, { activateAdventure: false }),
})

// Minimal mutation: update a turn (patch)
export const updateTurn = serverMutation({
  args: {
    turnId: v.id("turns"),
    patch: v.object({
      story: v.optional(storyValidator),
      characters: v.optional(v.array(v.any())),
      mode: v.optional(v.union(v.literal("exploration"), v.literal("combat"))),
      updatedAt: v.optional(v.number()),
      // The reaction the round waits on, as the engine keeps it. Null clears it.
      reaction: v.optional(v.union(pendingReactionValidator, v.null())),
      // The focus moment drawing the whole party in. Null clears it.
      focus: v.optional(v.union(focusValidator, v.null())),
    }),
  },
  handler: async (ctx, args) => {
    const turn = await ctx.db.get(args.turnId)
    if (!turn) throw new Error("Turn not found")
    const { reaction, focus, ...patch } = args.patch
    // Only the turn the game is on, so one that thought too long never rewrites a round already past.
    await assertCurrentTurn(ctx, turn, { sheetsOnly: !patch.story && !patch.mode && !reaction && !focus })
    await ctx.db.patch(args.turnId, {
      ...patch,
      ...(reaction === undefined ? {} : { reaction: reaction ?? undefined }),
      ...(focus === undefined ? {} : { focus: focus ?? undefined }),
    })
    return true
  },
})

// One beat's changes merged into the turn in one transaction, so parallel heroes never drop each other's writes
// (packages/gm-core/src/story/merge-turn.ts).
export const mergeTurn = serverMutation({
  args: {
    turnId: v.id("turns"),
    appendStory: v.optional(storyValidator),
    patchCharacters: v.optional(v.array(v.object({ id: v.string(), character: v.any(), was: v.optional(v.any()) }))),
    actor: v.optional(v.string()),
    mode: v.optional(v.union(v.literal("exploration"), v.literal("combat"))),
    focus: v.optional(v.object({ set: v.optional(v.union(focusValidator, v.null())), pullIn: v.optional(v.string()) })),
    reaction: v.optional(v.union(pendingReactionValidator, v.null())),
    updatedAt: v.optional(v.number()),
  },
  handler: async (ctx, { turnId, ...merge }) => {
    const turn = await ctx.db.get(turnId)
    if (!turn) throw new Error("Turn not found")
    const sheetsOnly = !merge.appendStory?.length && !merge.mode && !merge.focus && merge.reaction === undefined
    await assertCurrentTurn(ctx, turn, { sheetsOnly })
    const fields = mergeTurnFields(turn as Parameters<typeof mergeTurnFields>[0], merge)
    if (Object.keys(fields).length) await ctx.db.patch(turnId, fields as Partial<Doc<"turns">>)
    return await ctx.db.get(turnId)
  },
})

// A player's answer to a reaction, kept only while the offer still stands, so one sent twice or too late changes nothing.
export const answerReaction = serverMutation({
  args: { turnId: v.id("turns"), characterId: v.string(), take: v.boolean() },
  handler: async (ctx, { turnId, characterId, take }) => {
    const turn = await ctx.db.get(turnId)
    if (!turn) throw new Error("Turn not found")
    await assertCurrentTurn(ctx, turn)
    const check = canAnswerReaction(turn.reaction, characterId)
    if (check.ok) await ctx.db.patch(turnId, { reaction: answerPendingReaction(turn.reaction, characterId, take), updatedAt: Date.now() })
    return check
  },
})

// Minimal mutation: patch adventure (shared guarded handler with convex/adventure.ts)
export const patchAdventure = serverMutation({
  args: {
    adventureId: v.id("adventures"),
    patch: adventurePatchValidator,
  },
  handler: async (ctx, args) => applyAdventurePatch(ctx, args.adventureId, args.patch),
})
