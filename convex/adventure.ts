import { CROSSING, resolveReadingPayment } from "../packages/gm-core/src/story/road"
import { ConvexError, v } from "convex/values"
import { userCanAccessAdventure } from "../packages/gm-core/src/can-access"
import { partyNameSchema } from "../packages/gm-core/src/story/party-name"
import { joinHeldSeat, sheetId } from "../packages/gm-core/src/host/seating"
import { slotOf, transitionTurnSlot, withSlot } from "../packages/gm-core/src/sheet/turn-slot"
import { mergeKnowledge } from "../packages/gm-core/src/story/knowledge"
import { gearChanged } from "../packages/gm-core/src/story/gear-commit"
import { mergeTurnFields } from "../packages/gm-core/src/story/merge-turn"
import { roomChanges } from "../packages/gm-core/src/story/room-changes"
import { mergeWorldState } from "../packages/gm-core/src/story/world-state"
import type { Doc, Id } from "./_generated/dataModel"
import {
  adventurePatchValidator,
  applyAdventurePatch,
  assertAdventureActiveForAdvance,
  assertAdventureTransition,
  assertCurrentTurn,
  contentRefValidator,
  createTurnArgs,
  encounterModeValidator,
  generatedByValidator,
  hotspotValidator,
  insertTurn,
} from "./lib/adventureTransitions"
import { serverAction, serverMutation, serverQuery } from "./serverSecret"
import {
  adventureClockValidator,
  crimeRuntimeStateValidator,
  focusValidator,
  hazardRuntimeStateValidator,
  knowledgeValidator,
  merchantsStateValidator,
  partyPackValidator,
  driftValidator,
  judgedValidator,
  sceneFactsValidator,
  splitPartyValidator,
  storyValidator,
  worldObjectsStateValidator,
  worldStateValidator,
} from "./story"

// Create a new adventure
export const createAdventure = serverMutation({
  args: {
    planId: v.string(),
    settingId: v.string(),
    ownerId: v.string(),
    runType: v.optional(v.union(v.literal("campaign"), v.literal("practice"))),
    parentAdventureId: v.optional(v.id("adventures")),
    parentTurnId: v.optional(v.id("turns")),
    playerIds: v.array(v.string()),
    players: v.optional(
      v.array(
        v.object({
          userId: v.string(),
          characterId: v.string(),
          controlledBy: v.optional(v.literal("ai")),
        })
      )
    ),
    status: v.optional(v.union(v.literal("waitingForPlayers"), v.literal("active"), v.literal("completed"))),
    contentRef: v.optional(contentRefValidator),
    currentEncounterId: v.optional(v.string()),
    adventureSummaryMarkdown: v.optional(v.string()),
    worldState: v.optional(worldStateValidator),
    partyPack: v.optional(partyPackValidator),
    title: v.string(),
    startedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const now = Date.now()
    const parent = args.parentAdventureId ? await ctx.db.get(args.parentAdventureId) : null
    // When the caller explicitly provides a filtered carried worldState, preserve it as-is; otherwise inherit parent's.
    const seededWorldState = args.worldState ?? parent?.worldState
    const seededPartyPack = args.partyPack ?? parent?.partyPack
    const adventureId = await ctx.db.insert("adventures", {
      planId: args.planId,
      settingId: args.settingId,
      ownerId: args.ownerId,
      runType: args.runType ?? "campaign",
      parentAdventureId: args.parentAdventureId,
      parentTurnId: args.parentTurnId,
      playerIds: args.playerIds,
      players: args.players,
      status: args.status,
      startedAt: args.startedAt,
      endedAt: undefined,
      currentTurnId: undefined,
      currentEncounterId: args.currentEncounterId,
      contentRef: args.contentRef,
      adventureSummaryMarkdown: args.adventureSummaryMarkdown,
      discoveries: [],
      entityUpdates: [],
      openThreads: [],
      resolvedThreadIds: [],
      ...(seededWorldState ? { worldState: seededWorldState } : {}),
      ...(parent?.partyName ? { partyName: parent.partyName } : {}),
      ...(seededPartyPack ? { partyPack: seededPartyPack } : {}),
      title: args.title,
      createdAt: now,
      updatedAt: now,
    })
    return adventureId
  },
})

// Join an existing adventure
export const joinAdventure = serverMutation({
  args: {
    adventureId: v.id("adventures"),
    userId: v.string(),
    characterId: v.string(),
  },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) throw new Error("Adventure not found")
    if ((adventure.runType ?? "campaign") === "practice") {
      throw new Error("Practice runs are private and do not allow joining")
    }
    if (adventure.status !== "waitingForPlayers" || adventure.currentTurnId) {
      throw new Error("This game has already started")
    }

    // Check if user is already in the adventure. A hosted game's guest may take several held heroes.
    const existingPlayer = adventure.players?.find((p) => p.userId === args.userId && p.controlledBy !== "ai")
    if (existingPlayer && !adventure.host?.seats?.length) {
      throw new Error("User is already in this adventure")
    }

    // Check if character is already taken. A hero's key and their bare id are the same hero, and two would share a turn.
    const characterTaken = adventure.players?.some((p) => sheetId(p.characterId) === sheetId(args.characterId))
    if (characterTaken) {
      throw new Error("Character is already taken")
    }

    // A hosted game with held seats takes only those heroes, each once. Each player's copy of a hero has its own
    // key, so heroes are matched by sheet id. Its open seats fill only through the host's approval, in hosting.ts.
    const heldCheck = joinHeldSeat(adventure, { userId: args.userId, characterId: args.characterId })
    if (!heldCheck.ok) throw new Error(heldCheck.error)

    // Add the player to the adventure
    const updatedPlayers = [
      ...(adventure.players || []),
      {
        userId: args.userId,
        characterId: args.characterId,
      },
    ]

    const now = Date.now()

    await ctx.db.patch(args.adventureId, {
      players: updatedPlayers,
      playerIds: adventure.playerIds.includes(args.userId) ? adventure.playerIds : [...adventure.playerIds, args.userId],
      updatedAt: now,
    })

    return true
  },
})

// Add an AI-controlled companion to a lobby. Owner-only; the entry carries the
// owner's userId plus the "ai" marker, and is NOT added to playerIds (that
// stays human clerk ids for access control and cost splitting).
export const addAiCompanion = serverMutation({
  args: {
    adventureId: v.id("adventures"),
    requesterId: v.string(),
    characterId: v.string(),
    maxParty: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) throw new Error("Adventure not found")
    if (adventure.ownerId !== args.requesterId) throw new Error("Only the adventure owner can manage AI companions")
    if (adventure.host) throw new Error("A hosted game's seats are changed from the host's app")
    if (adventure.status !== "waitingForPlayers") throw new Error("AI companions can only be changed before the adventure starts")

    const characterTaken = adventure.players?.some((p) => sheetId(p.characterId) === sheetId(args.characterId))
    if (characterTaken) throw new Error("Character is already taken")
    if (typeof args.maxParty === "number" && (adventure.players?.length ?? 0) >= args.maxParty) {
      throw new Error("The party is already full")
    }

    await ctx.db.patch(args.adventureId, {
      players: [...(adventure.players || []), { userId: adventure.ownerId, characterId: args.characterId, controlledBy: "ai" as const }],
      updatedAt: Date.now(),
    })

    return true
  },
})

export const removeAiCompanion = serverMutation({
  args: {
    adventureId: v.id("adventures"),
    requesterId: v.string(),
    characterId: v.string(),
  },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) throw new Error("Adventure not found")
    if (adventure.ownerId !== args.requesterId) throw new Error("Only the adventure owner can manage AI companions")
    if (adventure.host) throw new Error("A hosted game's seats are changed from the host's app")
    if (adventure.status !== "waitingForPlayers") throw new Error("AI companions can only be changed before the adventure starts")

    const entry = adventure.players?.find((p) => p.characterId === args.characterId)
    if (!entry) throw new Error("Companion not found")
    if (entry.controlledBy !== "ai") throw new Error("That character is not an AI companion")

    await ctx.db.patch(args.adventureId, {
      players: (adventure.players || []).filter((p) => p.characterId !== args.characterId),
      updatedAt: Date.now(),
    })

    return true
  },
})

// Create a new turn for an adventure and mark it active
export const createTurn = serverMutation({
  args: createTurnArgs,
  handler: async (ctx, args) => insertTurn(ctx, args, { activateAdventure: true }),
})

// Query: Get current adventure and its current turn
export const getCurrentAdventure = serverQuery({
  args: { adventureId: v.id("adventures"), refreshKey: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) return null
    let currentTurn = null
    if (adventure.currentTurnId) {
      currentTurn = await ctx.db.get(adventure.currentTurnId as Id<"turns">)
    }
    return { adventure, currentTurn }
  },
})

// Mutation: Get current adventure and process NPC turn if needed
export const getCurrentAdventureWithNpcProcessing = serverMutation({
  args: { adventureId: v.id("adventures"), refreshKey: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) return null
    let currentTurn = null
    if (adventure.currentTurnId) {
      currentTurn = await ctx.db.get(adventure.currentTurnId as Id<"turns">)
    } else {
    }
    return { adventure, currentTurn }
  },
})

export const createAdventureWithFirstTurn = serverMutation({
  args: {
    planId: v.string(),
    settingId: v.string(),
    ownerId: v.string(),
    runType: v.optional(v.union(v.literal("campaign"), v.literal("practice"))),
    parentAdventureId: v.optional(v.id("adventures")),
    parentTurnId: v.optional(v.id("turns")),
    playerIds: v.array(v.string()),
    title: v.string(),
    startedAt: v.number(),
    playerInput: v.string(),
    turn: v.object({
      encounterId: v.string(),
      title: v.string(),
      story: storyValidator,
      characters: v.array(v.any()),
      order: v.number(),
      mode: v.optional(encounterModeValidator),
      hotspots: v.optional(v.array(hotspotValidator)),
      adventurePatch: v.optional(v.any()),
      transition: v.optional(v.any()),
      generatedBy: v.optional(generatedByValidator),
    }),
    rollRequirement: v.optional(v.any()),
    contentRef: v.optional(contentRefValidator),
    currentEncounterId: v.optional(v.string()),
    adventureSummaryMarkdown: v.optional(v.string()),
    worldState: v.optional(worldStateValidator),
    partyPack: v.optional(partyPackValidator),
  },
  handler: async (ctx, args) => {
    const now = Date.now()
    const parent = args.parentAdventureId ? await ctx.db.get(args.parentAdventureId) : null
    // When the caller explicitly provides a filtered carried worldState, preserve it as-is; otherwise inherit parent's.
    const seededWorldState = args.worldState ?? parent?.worldState
    const seededPartyPack = args.partyPack ?? parent?.partyPack
    const adventureId = await ctx.db.insert("adventures", {
      planId: args.planId,
      settingId: args.settingId,
      ownerId: args.ownerId,
      runType: args.runType ?? "campaign",
      parentAdventureId: args.parentAdventureId,
      parentTurnId: args.parentTurnId,
      playerIds: args.playerIds,
      startedAt: args.startedAt,
      title: args.title,
      status: "active",
      currentEncounterId: args.currentEncounterId ?? args.turn.encounterId,
      contentRef: args.contentRef,
      adventureSummaryMarkdown: args.adventureSummaryMarkdown,
      discoveries: [],
      entityUpdates: [],
      openThreads: [],
      resolvedThreadIds: [],
      ...(seededWorldState ? { worldState: seededWorldState } : {}),
      ...(parent?.partyName ? { partyName: parent.partyName } : {}),
      ...(seededPartyPack ? { partyPack: seededPartyPack } : {}),
      createdAt: now,
      updatedAt: now,
    })

    // --- Use rollRequirement from args, no AI calls here ---
    const turn = { ...args.turn }
    // The roll is the hero's whose words opened the game, never that of an NPC listed ahead of them.
    const hero = turn.characters.find((c) => c.type === "pc")
    if (args.rollRequirement && hero) {
      turn.characters = turn.characters.map((c) => (c.id === hero.id ? withSlot(c, { phase: "awaiting_roll", required: args.rollRequirement }) : c))
    }

    const turnId = await ctx.db.insert("turns", {
      adventureId,
      ...turn,
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.patch(adventureId, { currentTurnId: turnId, updatedAt: now })
    return { adventureId, turnId }
  },
})

// Action: AI rewrite of reply (no DB access)
export const aiRewriteReply = serverAction({
  args: {
    characterName: v.string(),
    playerInput: v.string(),
    narrativeContext: v.optional(v.string()),
  },
  handler: async (_ctx, args) => {
    // TODO: Call your AI service here (Google Gemini, etc.)
    // For now, just return the playerInput as a placeholder
    return args.playerInput
  },
})

// Mutation: Submit reply (updates turn with AI result)
export const submitReply = serverMutation({
  args: {
    turnId: v.id("turns"),
    characterId: v.string(),
    // The reply as beats, the player's own words first.
    story: storyValidator,
    rollRequirement: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const turn = await ctx.db.get(args.turnId)
    if (!turn) throw new Error("Turn not found")
    await assertCurrentTurn(ctx, turn)
    const character = turn.characters.find((c) => c.id === args.characterId)
    if (!character) throw new Error("Character not found")
    if (character.hasReplied) throw new Error("This character already acted or is unavailable.")
    const nextSlot = transitionTurnSlot(slotOf(character), { type: "reply", required: args.rollRequirement || undefined })
    const story = [...turn.story, ...args.story]

    // Use rollRequirement from args, do not call AI here!
    const adventureDoc = turn.encounterId === CROSSING ? await ctx.db.get(turn.adventureId) : null
    const payment = resolveReadingPayment(turn.encounterId, character.id, args.story, turn.characters, adventureDoc?.partyPack)
    const updatedCharacters = turn.characters.map((c) => {
      let nextChar = c
      if (payment && (payment.source === "hero" || payment.source === "companion") && c.id === payment.payerId && c.sheet) {
        nextChar = { ...nextChar, sheet: { ...nextChar.sheet, copper: payment.copper } }
      }
      return nextChar.id === args.characterId ? withSlot(nextChar, nextSlot) : nextChar
    })
    if (payment?.source === "party-pack" && adventureDoc?.partyPack) {
      await ctx.db.patch(turn.adventureId, {
        partyPack: { ...adventureDoc.partyPack, copper: payment.partyCopper },
        updatedAt: Date.now(),
      })
    }

    await ctx.db.patch(args.turnId, {
      story,
      characters: updatedCharacters,
    })
    const speakerVotes = await ctx.db
      .query("conversationVotes")
      .withIndex("by_turn_speaker", (q) => q.eq("turnId", args.turnId).eq("speakerId", args.characterId))
      .collect()
    for (const vote of speakerVotes) await ctx.db.delete(vote._id)
    return await ctx.db.get(args.turnId)
  },
})

// Internal query: Get a turn by ID
export const getTurnById = serverQuery({
  args: { turnId: v.id("turns") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.turnId)
  },
})

// Query: Get a turn by adventure ID and order
export const getTurnByOrder = serverQuery({
  args: {
    adventureId: v.id("adventures"),
    order: v.number(),
  },
  handler: async (ctx, args) => {
    const turn = await ctx.db
      .query("turns")
      .withIndex("by_adventure_order", (q) => q.eq("adventureId", args.adventureId).eq("order", args.order))
      .first()
    return turn
  },
})

// Query: Get an adventure's turns in order, or only those from the turn order `from` on
export const getTurnsByAdventure = serverQuery({
  args: { adventureId: v.id("adventures"), from: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("turns")
      .withIndex("by_adventure_order", (q) => {
        const turns = q.eq("adventureId", args.adventureId)
        return args.from === undefined ? turns : turns.gte("order", args.from)
      })
      .order("asc")
      .collect()
  },
})

// Action: Get encounter context (intro/instructions)
export const getEncounterContext = serverAction({
  args: { encounterId: v.string() },
  handler: async () => {
    // TODO: Implement real logic to fetch encounter context
    // Placeholder
    return {
      intro: "Encounter intro goes here.",
      instructions: "Encounter instructions go here.",
    }
  },
})

// Query: Get adventure by ID
export const getAdventureById = serverQuery({
  args: { adventureId: v.id("adventures") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.adventureId)
  },
})

// Internal mutation: Patch an adventure by ID
export const patchAdventure = serverMutation({
  args: {
    adventureId: v.id("adventures"),
    patch: adventurePatchValidator,
  },
  handler: async (ctx, args) => applyAdventurePatch(ctx, args.adventureId, args.patch),
})

// Mutation: Set Storyview auto-narration settings (toggle and pause state).
// Authorization happens in the calling Next server action/route.
export const setStoryviewSettings = serverMutation({
  args: {
    adventureId: v.id("adventures"),
    storyview: v.object({
      autoEnabled: v.boolean(),
      updatedBy: v.string(),
      updatedAt: v.number(),
      paused: v.optional(
        v.object({
          reason: v.literal("insufficient_tokens"),
          shortUserIds: v.array(v.string()),
          estimatedShare: v.number(),
          at: v.number(),
        })
      ),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.adventureId, { storyview: args.storyview, updatedAt: Date.now() })
    return true
  },
})

export const commitWikiTurnAdvance = serverMutation({
  args: {
    adventureId: v.id("adventures"),
    expectedCurrentTurnId: v.id("turns"),
    expectedCurrentEncounterId: v.string(),
    expectedContentHash: v.optional(v.string()),
    /** Version metadata of the freshly compiled content, used to re-pin on drift. */
    currentContentVersion: v.optional(v.string()),
    currentVersionId: v.optional(v.string()),
    nextEncounterId: v.string(),
    title: v.string(),
    story: storyValidator,
    characters: v.array(v.any()),
    order: v.number(),
    mode: v.optional(encounterModeValidator),
    hotspots: v.optional(v.array(hotspotValidator)),
    adventurePatch: v.optional(v.any()),
    transition: v.optional(v.any()),
    generatedBy: v.optional(generatedByValidator),
    isFinalEncounter: v.optional(v.boolean()),
    // Focus moment opening the new turn (written atomically on insert).
    focus: v.optional(focusValidator),
    // Encounter-scoped publicly settled scene facts opening the new turn.
    sceneFacts: v.optional(sceneFactsValidator),
    // How far the bank has gone by since the encounter's boat cast off.
    drift: v.optional(driftValidator),
    // What the judge has settled in this scene, by question.
    judged: v.optional(judgedValidator),
    // What characters learned in the round, merged into the adventure's.
    knowledge: v.optional(knowledgeValidator),
    // Engine-owned world state updates to merge into the adventure's.
    worldState: v.optional(worldStateValidator),
    partyName: v.optional(v.string()),
    // Shared Party Pack updated with overflow loot / coin.
    partyPack: v.optional(partyPackValidator),
    // Engine-tracked locks, traps, secrets, and stolen pockets.
    hazards: v.optional(hazardRuntimeStateValidator),
    // Engine-tracked witness alerts, fines, and watchhouse jail state.
    crime: v.optional(crimeRuntimeStateValidator),
    // Elapsed adventure time and SRD duration/cooldown timers.
    clock: v.optional(adventureClockValidator),
    // Persistent interactive world objects, containers, structures, wards, and utility tokens.
    worldObjects: v.optional(worldObjectsStateValidator),
    // Per-hero split-party encounter & isolated scene state.
    splitParty: v.optional(splitPartyValidator),
  },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) throw new Error("Adventure not found")
    assertAdventureActiveForAdvance(adventure)
    const nextStatus = args.isFinalEncounter ? "completed" : "active"
    assertAdventureTransition(adventure.status, nextStatus)
    if (adventure.currentTurnId !== args.expectedCurrentTurnId) {
      throw new Error("Stale turn advance: current turn changed")
    }
    if ((adventure.currentEncounterId ?? args.expectedCurrentEncounterId) !== args.expectedCurrentEncounterId) {
      throw new Error("Stale turn advance: current encounter changed")
    }
    // Content-hash drift is NOT a dead-end: the runtime always compiles the
    // latest content, so the pinned contentRef is provenance, not a load
    // selector. When the plan's content was edited mid-playthrough, re-pin the
    // adventure to the content that actually generated this turn and continue.
    // The turn/encounter guards above remain the real concurrency protection.
    let contentRefRepin: typeof adventure.contentRef
    if (args.expectedContentHash && adventure.contentRef && adventure.contentRef.contentHash !== args.expectedContentHash) {
      console.log(
        `[commitWikiTurnAdvance] Content hash drift for adventure ${args.adventureId}: ` + `${adventure.contentRef.contentHash} -> ${args.expectedContentHash}. Re-pinning to current content.`
      )
      contentRefRepin = {
        ...adventure.contentRef,
        contentHash: args.expectedContentHash,
        ...(args.currentContentVersion ? { contentVersion: args.currentContentVersion } : {}),
        ...(args.currentVersionId ? { versionId: args.currentVersionId } : {}),
      }
    }

    const existing = await ctx.db
      .query("turns")
      .withIndex("by_adventure_order", (q) => q.eq("adventureId", args.adventureId).eq("order", args.order))
      .first()
    if (existing) throw new Error(`A turn with order ${args.order} already exists for this adventure.`)

    const now = Date.now()
    const turnId = await ctx.db.insert("turns", {
      adventureId: args.adventureId,
      encounterId: args.nextEncounterId,
      title: args.title,
      story: args.story,
      characters: args.characters,
      order: args.order,
      previousClockSeconds: adventure.clock?.seconds ?? 0,
      ...(args.mode ? { mode: args.mode } : {}),
      ...(args.hotspots?.length ? { hotspots: args.hotspots } : {}),
      ...(args.focus ? { focus: args.focus } : {}),
      ...roomChanges(args.nextEncounterId, args.hazards ?? adventure.hazards, args.expectedCurrentEncounterId),
      ...(args.sceneFacts?.length ? { sceneFacts: args.sceneFacts } : {}),
      ...(args.drift ? { drift: args.drift } : {}),
      ...(args.judged ? { judged: args.judged } : {}),
      isFinalEncounter: args.isFinalEncounter,
      adventurePatch: args.adventurePatch,
      transition: args.transition,
      generatedBy: args.generatedBy,
      createdAt: now,
      updatedAt: now,
    })

    const discoveries = [...(adventure.discoveries ?? []), ...((args.adventurePatch?.discoveries as unknown[]) ?? [])]
    const entityUpdates = [...(adventure.entityUpdates ?? []), ...((args.adventurePatch?.entityUpdates as unknown[]) ?? [])]
    const openThreads = mergeThreads(
      adventure.openThreads ?? [],
      (args.adventurePatch?.openThreads as Array<{ id?: string }> | undefined) ?? [],
      (args.adventurePatch?.resolvedThreadIds as string[] | undefined) ?? []
    )
    const resolvedThreadIds = Array.from(new Set([...(adventure.resolvedThreadIds ?? []), ...((args.adventurePatch?.resolvedThreadIds as string[] | undefined) ?? [])]))
    const summaryDelta = typeof args.adventurePatch?.summaryDelta === "string" ? args.adventurePatch.summaryDelta : ""
    const adventureSummaryMarkdown = summaryDelta ? [adventure.adventureSummaryMarkdown, summaryDelta].filter(Boolean).join("\n\n") : adventure.adventureSummaryMarkdown

    await ctx.db.patch(args.adventureId, {
      currentTurnId: turnId,
      currentEncounterId: args.nextEncounterId,
      adventureSummaryMarkdown,
      discoveries,
      entityUpdates,
      openThreads,
      resolvedThreadIds,
      ...(args.knowledge?.length ? { knowledge: mergeKnowledge(adventure.knowledge, args.knowledge) } : {}),
      ...(args.worldState ? { worldState: mergeWorldState(adventure.worldState, args.worldState) } : {}),
      // A choice at the gate never overwrites a player edit made while the GM was working.
      ...(adventure.partyName === undefined && args.partyName ? { partyName: partyNameSchema.parse(args.partyName) } : {}),
      ...(args.partyPack ? { partyPack: args.partyPack } : {}),
      ...(args.hazards ? { hazards: args.hazards } : {}),
      ...(args.crime ? { crime: args.crime } : {}),
      ...(args.clock ? { clock: args.clock } : {}),
      ...(args.worldObjects ? { worldObjects: args.worldObjects } : {}),
      ...(args.splitParty ? { splitParty: args.splitParty } : {}),
      ...(contentRefRepin ? { contentRef: contentRefRepin } : {}),
      status: args.isFinalEncounter ? "completed" : "active",
      endedAt: args.isFinalEncounter ? now : adventure.endedAt,
      updatedAt: now,
    })

    // Clear any listener votes from the completed turn as the new turn opens.
    const priorVotes = await ctx.db
      .query("conversationVotes")
      .withIndex("by_adventure_turn", (q) => q.eq("adventureId", args.adventureId).eq("turnId", args.expectedCurrentTurnId))
      .collect()
    for (const vote of priorVotes) await ctx.db.delete(vote._id)

    return { turnId, adventureId: args.adventureId }
  },
})

function mergeThreads(existing: unknown[], added: Array<{ id?: string }>, resolvedIds: string[]): unknown[] {
  const resolved = new Set(resolvedIds)
  const byId = new Map<string, unknown>()
  for (const thread of existing) {
    const id = thread && typeof thread === "object" && "id" in thread ? String((thread as { id: unknown }).id) : ""
    if (id && !resolved.has(id)) byId.set(id, thread)
  }
  for (const thread of added) {
    if (thread.id && !resolved.has(thread.id)) byId.set(thread.id, thread)
  }
  return [...byId.values()]
}

// Query: Get turn navigation info (efficient - minimal data transfer)
export const getTurnNavigationInfo = serverQuery({
  args: { adventureId: v.id("adventures") },
  handler: async (ctx, args) => {
    // Get adventure with current turn info
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) return null

    // Count total turns efficiently
    const turns = await ctx.db
      .query("turns")
      .withIndex("by_adventure", (q) => q.eq("adventureId", args.adventureId))
      .collect()

    const totalTurns = turns.length

    // Get current turn order if exists
    let currentTurnOrder = null
    if (adventure.currentTurnId) {
      const currentTurn = await ctx.db.get(adventure.currentTurnId as Id<"turns">)
      currentTurnOrder = currentTurn?.order || null
    }

    return {
      totalTurns,
      currentTurnOrder,
    }
  },
})

// Query: Get all adventures (for admin), with the latest round, scene, activity timestamp,
// and whether any player has taken a turn from each game's current turn.
export const getAllAdventures = serverQuery({
  handler: async (ctx) => {
    const adventures = await ctx.db.query("adventures").order("desc").collect()
    return Promise.all(
      adventures.map(async (adventure) => {
        const currentTurn = adventure.currentTurnId ? await ctx.db.get(adventure.currentTurnId) : null
        const rounds = currentTurn?.order ?? 0
        const hasPlayerReply =
          rounds > 1 ||
          adventure.status === "completed" ||
          Boolean(currentTurn?.story?.some((beat) => beat.kind === "reply")) ||
          Boolean(currentTurn?.characters?.some((character) => character.type === "pc" && character.hasReplied))
        const lastPlayedAt = currentTurn
          ? (currentTurn.updatedAt ?? currentTurn.createdAt)
          : (adventure.updatedAt ?? adventure.startedAt ?? adventure.createdAt)
        return {
          ...adventure,
          rounds,
          currentScene: currentTurn?.title,
          turnMode: currentTurn?.mode,
          hasPlayerReply,
          lastPlayedAt,
        }
      })
    )
  },
})

// Admin cleanup: delete an adventure and every dependent row (turns, turn
// audio manifests, chat, reports, a hosted game's GM jobs). Authorization
// happens in the calling server action (requireAdmin) — keep this mutation
// out of client reach.
export const deleteAdventureCascade = serverMutation({
  args: {
    adventureId: v.id("adventures"),
  },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) throw new Error("Adventure not found")

    const turns = await ctx.db
      .query("turns")
      .withIndex("by_adventure", (q) => q.eq("adventureId", args.adventureId))
      .collect()
    let audioCount = 0
    for (const turn of turns) {
      const audioRows = await ctx.db
        .query("turnAudio")
        .withIndex("by_turn", (q) => q.eq("turnId", turn._id))
        .collect()
      for (const row of audioRows) {
        await ctx.db.delete(row._id)
        audioCount++
      }
      await ctx.db.delete(turn._id)
    }

    const chatMessages = await ctx.db
      .query("chat_messages")
      .withIndex("by_adventure_created", (q) => q.eq("adventureId", args.adventureId))
      .collect()
    for (const message of chatMessages) {
      await ctx.db.delete(message._id)
    }

    const reports = await ctx.db
      .query("adventure_reports")
      .withIndex("by_adventure_created", (q) => q.eq("adventureId", args.adventureId))
      .collect()
    for (const report of reports) {
      await ctx.db.delete(report._id)
    }

    const jobs = await ctx.db
      .query("gmJobs")
      .withIndex("by_adventure", (q) => q.eq("adventureId", args.adventureId))
      .collect()
    for (const job of jobs) {
      await ctx.db.delete(job._id)
    }

    const votes = await ctx.db
      .query("conversationVotes")
      .withIndex("by_adventure_turn", (q) => q.eq("adventureId", args.adventureId))
      .collect()
    for (const vote of votes) {
      await ctx.db.delete(vote._id)
    }

    // The host's last sign of life, and the tickets of players watching it.
    const presence = await ctx.db
      .query("hostPresence")
      .withIndex("by_adventure", (q) => q.eq("adventureId", args.adventureId))
      .collect()
    const watches = await ctx.db
      .query("turnWatches")
      .withIndex("by_adventure", (q) => q.eq("adventureId", args.adventureId))
      .collect()
    for (const row of [...presence, ...watches]) await ctx.db.delete(row._id)

    await ctx.db.delete(args.adventureId)

    return {
      deletedTurns: turns.length,
      deletedAudioManifests: audioCount,
      deletedChatMessages: chatMessages.length,
      deletedReports: reports.length,
      deletedJobs: jobs.length,
    }
  },
})

export const getAdventuresByPlayer = serverQuery({
  args: {
    playerId: v.string(),
    status: v.optional(v.union(v.literal("waitingForPlayers"), v.literal("active"), v.literal("completed"))),
    runType: v.optional(v.union(v.literal("campaign"), v.literal("practice"))),
  },
  handler: async (ctx, args) => {
    // With a status, only the adventures in it are read, newest first either way.
    const { status } = args
    const adventures = ctx.db.query("adventures")
    let q = (status ? adventures.withIndex("by_status_started", (q) => q.eq("status", status)) : adventures.withIndex("by_started")).order("desc")
    if (args.runType) {
      q = q.filter((q) => q.eq(q.field("runType"), args.runType))
    }
    const all = await q.collect()
    return all.filter((a) => Array.isArray(a.playerIds) && a.playerIds.includes(args.playerId))
  },
})

// Query: Get adventure lobby data with real-time updates
export const getAdventureLobbyData = serverQuery({
  args: { adventureId: v.id("adventures") },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) return null
    return {
      id: adventure._id,
      title: adventure.title,
      status: adventure.status,
      players: adventure.players || [],
      playerIds: adventure.playerIds || [],
      updatedAt: adventure.updatedAt,
    }
  },
})

export const nameParty = serverMutation({
  args: { adventureId: v.id("adventures"), userId: v.string(), name: v.string() },
  handler: async (ctx, { adventureId, userId, name }) => {
    const adventure = await ctx.db.get(adventureId)
    if (!adventure || !userCanAccessAdventure(userId, adventure)) throw new ConvexError("You are not in this party.")
    await ctx.db.patch(adventureId, { partyName: partyNameSchema.parse(name), updatedAt: Date.now() })
    return { ok: true }
  },
})

// Atomic deterministic commit for inventory & merchant mutations: updates turn characters (and optional concise engine
// narration beat) alongside the adventure's shared Party Pack, merchant and crime state in one Convex transaction.
export const commitGearAndPack = serverMutation({
  args: {
    adventureId: v.id("adventures"),
    turnId: v.id("turns"),
    patchCharacters: v.array(v.object({ id: v.string(), character: v.any() })),
    appendStory: v.optional(storyValidator),
    partyPack: v.optional(partyPackValidator),
    merchants: v.optional(merchantsStateValidator),
    crime: v.optional(crimeRuntimeStateValidator),
    // What the caller read before working out its change: the Party Pack, merchants and crime as they were (null for
    // none), and the heroes it changed. Given, the commit is refused when any of it has changed since, so two trades
    // worked out from one read never both land.
    expected: v.optional(
      v.object({
        partyPack: v.optional(v.any()),
        merchants: v.optional(v.any()),
        crime: v.optional(v.any()),
        characters: v.optional(v.array(v.object({ id: v.string(), character: v.any() }))),
      })
    ),
  },
  handler: async (ctx, args) => {
    const adventure = await ctx.db.get(args.adventureId)
    if (!adventure) throw new Error("Adventure not found")
    assertAdventureActiveForAdvance(adventure)
    if (adventure.currentTurnId !== args.turnId) {
      throw new Error("Stale turn: current turn changed")
    }
    const turn = await ctx.db.get(args.turnId)
    if (!turn || turn.adventureId !== args.adventureId) throw new Error("Turn not found")
    if (args.expected && gearChanged(adventure, turn, args.expected)) {
      throw new ConvexError({
        code: "stale_gear_commit",
        message: "Stale gear commit: the pack, a merchant, a fine or a hero changed since it was read",
      })
    }
    const now = Date.now()
    const fields = mergeTurnFields(turn as Parameters<typeof mergeTurnFields>[0], {
      patchCharacters: args.patchCharacters,
      ...(args.appendStory?.length ? { appendStory: args.appendStory } : {}),
      updatedAt: now,
    })
    if (Object.keys(fields).length) {
      await ctx.db.patch(args.turnId, fields as Partial<Doc<"turns">>)
    }
    if (args.partyPack !== undefined || args.merchants !== undefined || args.crime !== undefined) {
      await ctx.db.patch(args.adventureId, {
        ...(args.partyPack !== undefined ? { partyPack: args.partyPack } : {}),
        ...(args.merchants !== undefined ? { merchants: args.merchants } : {}),
        ...(args.crime !== undefined ? { crime: args.crime } : {}),
        updatedAt: now,
      })
    }
    return { ok: true as const }
  },
})
