"use server"

import { auth } from "@clerk/nextjs/server"
import { introTurn } from "@d20/gm-core/story/turn"
import { redirect } from "next/navigation"
import { after } from "next/server"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { convex } from "@/lib/convex/server"
import { seatHost } from "@/lib/host/server"
import { readJsonFromS3 } from "@/lib/s3-utils"
import { maybeTriggerStoryviewAutoGeneration } from "@/lib/services/turn-audio-service"
import { isLocalWikiAdventure } from "@/lib/wiki-adventures/local-runtime"
import { loadAdventurePlanForRuntime } from "@/lib/wiki-adventures/plan-view"
import { startWikiAdventure } from "@/lib/wiki-adventures/start"
import type { AdventurePlan } from "@/types/adventure-plan"

// Helper to safely extract id and name from characterTemplate
function getCharacterIdAndName(characterTemplate: unknown, player: { characterId: string }) {
  if (characterTemplate && typeof characterTemplate === "object" && "id" in characterTemplate && typeof (characterTemplate as { id?: unknown }).id === "string") {
    return {
      id: (characterTemplate as { id: string }).id,
      name: (characterTemplate as { name?: string }).name || "Unnamed",
    }
  }
  return {
    id: player.characterId || "",
    name:
      characterTemplate && typeof characterTemplate === "object" && "name" in characterTemplate && typeof (characterTemplate as { name?: unknown }).name === "string"
        ? (characterTemplate as { name: string }).name
        : "Unnamed",
  }
}

// Starts a game waiting in its lobby. The game says which adventure it plays, never the browser.
export async function startAdventure({ adventureId }: { adventureId: string }) {
  console.log("🎲 Server Action: startAdventure called", { adventureId })

  const { userId } = await auth()
  if (!userId) {
    throw new Error("Unauthorized: User must be signed in")
  }

  const adventure = await convex.query(api.adventure.getAdventureById, { adventureId: adventureId as Id<"adventures"> })
  if (!adventure) throw new Error("Adventure not found")
  // A hosted game's GM runs in the host's app, so only the host starts it. Any other is started by someone at its table.
  if (adventure.host) {
    if (adventure.host.userId !== userId) throw new Error("Only the host can start this game.")
  } else if (adventure.ownerId !== userId && !adventure.players?.some((player) => player.userId === userId)) {
    throw new Error("Only this game's players can start it.")
  }
  if (adventure.status !== "waitingForPlayers" || adventure.currentTurnId) throw new Error("This adventure has already started.")
  const { settingId, planId: adventurePlanId } = adventure

  try {
    // The adventure's plan: an authored adventure's from its markdown.
    const adventurePlan = await loadAdventurePlanForRuntime(settingId, adventurePlanId)
    if (!adventurePlan) {
      throw new Error("Adventure plan not found")
    }

    console.log(
      "🎲 Adventure plan loaded:",
      JSON.stringify(
        {
          title: adventurePlan.title,
          party: adventurePlan.party,
          premadeCharacterCount: adventurePlan.premadePlayerCharacters?.length || 0,
        },
        null,
        2
      )
    )

    if (isLocalWikiAdventure(settingId, adventurePlanId)) {
      await startWikiAdventure(await seatHost(adventure))
      return redirect(`/settings/${settingId}/${adventurePlanId}/${adventureId}`)
    }

    console.log(
      "🎲 Current adventure data:",
      JSON.stringify(
        {
          id: adventure._id,
          title: adventure.title,
          status: adventure.status,
          players: adventure.players,
          playerIds: adventure.playerIds,
        },
        null,
        2
      )
    )

    // Get the first encounter from the adventure plan
    const firstSection = adventurePlan.sections[0]
    const firstScene = firstSection.scenes[0]
    const firstEncounter = firstScene.encounters[0]

    if (!firstEncounter) {
      throw new Error("No encounters found in adventure plan")
    }

    console.log(
      "🎲 First encounter:",
      JSON.stringify(
        {
          id: firstEncounter.id,
          title: firstEncounter.title,
          skipInitialNpcTurns: firstEncounter.skipInitialNpcTurns,
        },
        null,
        2
      )
    )

    // Build the characters array from adventure players + NPCs
    const characters = []

    // Add player characters
    if (adventure.players) {
      for (const player of adventure.players) {
        let characterTemplate = null
        // If the characterId looks like an S3 path, load from S3
        if (typeof player.characterId === "string" && player.characterId.startsWith("characters/")) {
          try {
            characterTemplate = await readJsonFromS3(player.characterId)
          } catch (err) {
            console.error("Failed to load custom character from S3:", player.characterId, err)
            throw new Error("Failed to load custom character for player.")
          }
        } else {
          characterTemplate = adventurePlan.premadePlayerCharacters.find((pc) => pc.id === player.characterId)
        }
        if (characterTemplate) {
          // Use helper to get id and name
          const { id, name } = getCharacterIdAndName(characterTemplate, player)
          const pcCharacter = {
            ...characterTemplate,
            id,
            name,
            type: "pc" as const,
            userId: player.userId,
            controlledBy: player.controlledBy,
            initiative: Math.floor(Math.random() * 20) + 1, // Random initiative for now
            hasReplied: false,
            isComplete: false,
          }
          characters.push(pcCharacter)
        }
      }
    }

    // Add NPC characters from the encounter
    if (firstEncounter.npc) {
      for (const npcRef of firstEncounter.npc) {
        const npcTemplate = adventurePlan.npcs[npcRef.id]
        if (npcTemplate) {
          // For encounters with skipInitialNpcTurns, set initiative to 0 for all NPCs on the first turn
          const npcInitiative = firstEncounter.skipInitialNpcTurns ? 0 : npcRef.initialInitiative || Math.floor(Math.random() * 20) + 1

          if (firstEncounter.skipInitialNpcTurns) {
            console.log(`[startAdventure] Setting NPC initiative to 0 for first encounter with skipInitialNpcTurns: ${npcTemplate.name}`)
          }

          const npcCharacter = {
            ...npcTemplate,
            type: "npc" as const,
            initiative: npcInitiative,
            hasReplied: false,
            isComplete: false,
            behavior: npcRef.behavior,
          }
          characters.push(npcCharacter)
        }
      }
    }

    console.log(
      "🎲 Turn characters being created:",
      JSON.stringify(
        characters.map((c) => ({
          id: c.id,
          name: c.name,
          type: c.type,
          initiative: c.initiative,
          userId: c.type === "pc" ? c.userId : undefined,
        })),
        null,
        2
      )
    )

    // Create the first turn
    const turnId = await convex.mutation(api.adventure.createTurn, {
      adventureId: adventureId as Id<"adventures">,
      encounterId: firstEncounter.id,
      title: firstEncounter.title,
      ...introTurn(firstEncounter.intro ?? "", { cast: characters }),
      characters: characters,
      order: 1,
    })

    console.log("🎲 Successfully started adventure with first turn:", turnId)
    console.log("🎲 Turn created with", characters.length, "characters")
    after(() => maybeTriggerStoryviewAutoGeneration(turnId))
  } catch (error) {
    // redirect() throws NEXT_REDIRECT as its success signal; don't log it as a failure.
    const isRedirect = error && typeof error === "object" && "digest" in error && String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")
    if (!isRedirect) console.error("🎲 Failed to start adventure:", error)
    throw error
  }

  // Redirect to the adventure page (which will show the first turn)
  return redirect(`/settings/${settingId}/${adventurePlanId}/${adventureId}`)
}
