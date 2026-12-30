"use server"

import { auth } from "@clerk/nextjs/server"
import type { ReplyTarget } from "@d20/gm-core/sheet/encounter-mode"
import { inventoryActionSchema } from "@d20/gm-core/sheet/inventory"
import { stepCommandSchema } from "@d20/gm-core/sheet/step"
import { tradeActionSchema } from "@d20/gm-core/sheet/merchants"
import { levelUpChoicesSchema } from "@d20/gm-core/sheet/milestone"
import { standingOrdersSchema } from "@d20/gm-core/sheet/turn-effect"
import { api } from "@/convex/_generated/api"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { assertAdventureAccess, assertAdventureAccessByTurn } from "@/lib/adventure-access"
import { convex } from "@/lib/convex/server"
import { createServerCore } from "@/lib/gm-server/core"
import { refuseHostedTurn } from "@/lib/host/guard"
import { isHostOnline } from "@/lib/host/server"
import { readJsonFromS3 } from "@/lib/s3-utils"
import { loadAdventurePlanForRuntime } from "@/lib/wiki-adventures/plan-view"
import type { Adventure } from "@/types/adventure"
import type { PC } from "@/types/character"

// A reply in the player's own words. The GM writes it into the story as the hero's beats.
export async function processPlayerReply(args: { turnId: Id<"turns">; characterId: string; playerInput: string; target?: ReplyTarget }) {
  await refuseHostedTurn(args.turnId)
  return createServerCore().processPlayerReply(args)
}

// A player's answer to a reaction offered to their hero in the middle of an NPC's turn.
export async function answerReaction(args: { turnId: Id<"turns">; characterId: string; take: boolean }) {
  await refuseHostedTurn(args.turnId)
  return createServerCore().answerReaction(args)
}

// A player's standing orders for their hero's reactions, followed when an offer goes unanswered.
export async function setStandingOrders(args: { turnId: Id<"turns">; characterId: string; orders: Record<string, string> }) {
  await refuseHostedTurn(args.turnId)
  return createServerCore().setStandingOrders({ ...args, orders: standingOrdersSchema.parse(args.orders) })
}

// A player takes the level a finished adventure owes their hero. It needs no game master, so a hosted game's hero
// levels here too. What stops the level comes back as `problems`.
export async function levelUpHero(args: { turnId: Id<"turns">; characterId: string; choices: unknown }) {
  return createServerCore().levelUpHero({ ...args, choices: levelUpChoicesSchema.parse(args.choices) })
}

// Hit Point Dice a player spends for their hero as a Short Rest ends. Zero LLM calls.
export async function spendHitPointDice(args: { turnId: Id<"turns">; characterId: string; count?: number }) {
  await refuseHostedTurn(args.turnId)
  const count = args.count === undefined ? undefined : Math.max(0, Math.min(20, Math.floor(Number(args.count)) || 0))
  return createServerCore().spendHitPointDice({ turnId: args.turnId, characterId: args.characterId, count })
}

// Prepared spells a player swaps for their hero after a Long Rest (or Wizard Memorize Spell after a Short Rest). Zero LLM calls.
export async function prepareRestSpells(args: { turnId: Id<"turns">; characterId: string; spells: string[]; classId?: string }) {
  await refuseHostedTurn(args.turnId)
  return createServerCore().prepareRestSpells({
    turnId: args.turnId,
    characterId: args.characterId,
    spells: args.spells.slice(0, 40),
    ...(args.classId ? { classId: args.classId } : {}),
  })
}

export async function nameParty(turnId: Id<"turns">, name: string) {
  const { userId } = await auth()
  const { adventure } = await assertAdventureAccessByTurn(userId, turnId)
  return convex.mutation(api.adventure.nameParty, { adventureId: adventure._id, userId: userId!, name })
}

// A step the player pointed at on the stage: walk here, jump there. The engine makes it, with no GM call.
export async function stepHero(args: { turnId: Id<"turns">; characterId: string; command: unknown }) {
  await refuseHostedTurn(args.turnId)
  return createServerCore().moveHero({ ...args, command: stepCommandSchema.parse(args.command) })
}

// Deterministic equip/swap/attune/transfer action. Zero LLM calls. A hosted table's go through queueHostedAction.
export async function applyInventoryAction(args: { turnId: Id<"turns">; characterId: string; action: unknown }) {
  await refuseHostedTurn(args.turnId)
  return createServerCore().applyInventoryAction({ ...args, action: inventoryActionSchema.parse(args.action) })
}

// Deterministic merchant buy/sell/haggle action. Zero LLM calls. A hosted table's go through queueHostedAction.
export async function applyTradeAction(args: { turnId: Id<"turns">; characterId: string; action: unknown }) {
  await refuseHostedTurn(args.turnId)
  return createServerCore().applyTradeAction({ ...args, action: tradeActionSchema.parse(args.action) })
}

// Deterministic teammate roll assist (Help, Guidance, Bardic Inspiration) toggled/applied on a pending roll. Zero LLM calls.
export async function toggleRollAssist(args: { turnId: Id<"turns">; characterId: string; assistId: string; remove?: boolean }) {
  await refuseHostedTurn(args.turnId)
  return createServerCore().toggleRollAssist(args)
}

// `rerolled` is the d20 set aside when the player spent their hero's Heroic Inspiration on the throw.
export async function resolvePlayerRollResult(args: {
  turnId: Id<"turns">
  characterId: string
  result: number
  second?: number
  rerolled?: number
  bardicAssist?: { assistId: string; rolled: number }
  keepInspiration?: boolean
}): Promise<Doc<"turns"> | null> {
  await refuseHostedTurn(args.turnId)
  return (await createServerCore().resolvePlayerRollResult(args)) as Doc<"turns"> | null
}

export async function getActiveAdventureForUser() {
  const { userId } = await auth()
  if (!userId) return { activeAdventure: null, userId: null }

  // Query for adventures where the user is a player and status is 'active' or 'waitingForPlayers'
  const activeAdventures = await convex.query(api.adventure.getAdventuresByPlayer, {
    playerId: userId,
    status: "active",
  })
  const waitingAdventures = await convex.query(api.adventure.getAdventuresByPlayer, {
    playerId: userId,
    status: "waitingForPlayers",
  })

  const getRunPriority = (adventure: { runType?: "campaign" | "practice" }) => ((adventure.runType ?? "campaign") === "campaign" ? 0 : 1)
  const prioritizedActive = [...activeAdventures].sort((a, b) => getRunPriority(a) - getRunPriority(b))
  const prioritizedWaiting = [...waitingAdventures].sort((a, b) => getRunPriority(a) - getRunPriority(b))

  // Prefer active campaign, then active practice, then waiting campaign, then waiting practice.
  const adventure = prioritizedActive[0] || prioritizedWaiting[0]

  if (!adventure) return { activeAdventure: null, userId }

  // Load the adventure plan for party info
  const adventurePlan = await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId)
  if (!adventurePlan) return { activeAdventure: null, userId }

  // Map players to full PC objects from adventure plan
  const partyResults = await Promise.all(
    (adventure.players || []).map(async (player: { userId: string; characterId: string }) => {
      if (typeof player.characterId === "string" && player.characterId.startsWith("characters/")) {
        try {
          const character = (await readJsonFromS3(player.characterId)) as PC
          return { ...character, userId: player.userId }
        } catch {
          return null
        }
      }

      if (Array.isArray(adventurePlan.premadePlayerCharacters)) {
        const character = adventurePlan.premadePlayerCharacters.find((pc) => pc.id === player.characterId)
        if (character) {
          return { ...character, userId: player.userId }
        }
      }

      return null
    })
  )
  const party = partyResults.filter((char): char is PC => char !== null)

  // Return a shape compatible with Adventure type
  return {
    activeAdventure: {
      id: adventure._id,
      title: adventure.title,
      adventurePlanId: adventure.planId,
      settingId: adventure.settingId,
      ownerId: adventure.ownerId,
      runType: adventure.runType ?? "campaign",
      parentAdventureId: adventure.parentAdventureId,
      parentTurnId: adventure.parentTurnId,
      status: adventure.status,
      party,
      turns: [],
      startedAt: adventure.startedAt ? new Date(adventure.startedAt).toISOString() : "",
      endedAt: adventure.endedAt ? new Date(adventure.endedAt).toISOString() : undefined,
      pausedAt: undefined,
    } as Adventure,
    userId,
  }
}

// The owner takes a game off their player page, with its turns, chat and reports. Only the owner may, since the
// game is everyone's at the table. A game the desktop app hosts is left to the app, which ends it there.
export async function removeOwnAdventure(adventureId: Id<"adventures">) {
  const { userId } = await auth()
  if (!userId) throw new Error("Sign in to remove an adventure.")
  const adventure = await convex.query(api.adventure.getAdventureById, { adventureId })
  if (!adventure) return
  if (adventure.ownerId !== userId && adventure.host?.userId !== userId) throw new Error("Only the adventure’s owner can remove it.")
  // A hosted game can go once its desktop app is closed. While the app is open, it is ended there.
  if (adventure.host && (await isHostOnline(adventure))) throw new Error("This adventure is open in the desktop app. Close it there first.")
  await convex.mutation(api.adventure.deleteAdventureCascade, { adventureId })
}

export async function getAdventuresForUser() {
  const { userId } = await auth()
  if (!userId) return []

  // Fetch all adventures for this user (all statuses)
  const allStatuses: ("active" | "waitingForPlayers" | "completed")[] = ["active", "waitingForPlayers", "completed"]
  let adventures: any[] = []
  for (const status of allStatuses) {
    const result = await convex.query(api.adventure.getAdventuresByPlayer, {
      playerId: userId,
      status,
    })
    adventures = adventures.concat(result)
  }
  // Remove duplicates by id

  const unique = Object.values(
    adventures.reduce(
      (acc, adv) => {
        acc[adv._id] = adv
        return acc
      },
      {} as Record<string, (typeof adventures)[number]>
    )
  )
  return unique
}

export async function getNextAdventure({ settingId, adventurePlanId }: { settingId: string; adventurePlanId: string }) {
  // No auth required, this is public data
  const plan = await loadAdventurePlanForRuntime(settingId, adventurePlanId)
  if (!plan) return null
  return plan.nextAdventure || null
}

export async function getAdventureLobbyData(adventureId: Id<"adventures">) {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")
  await assertAdventureAccess(userId, adventureId)
  return convex.query(api.adventure.getAdventureLobbyData, { adventureId })
}
