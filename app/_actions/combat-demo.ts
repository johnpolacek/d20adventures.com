"use server"

import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { api } from "@/convex/_generated/api"
import { combatDemoParty, COMBAT_DEMO_TITLE } from "@/lib/combat-demo"
import { COMBAT_DEMO_START_HREF } from "@/lib/combat-demo-start"
import { convex } from "@/lib/convex/server"
import { assertBudget } from "@/lib/gm-server/budget"
import { updateJsonOnS3 } from "@/lib/s3-utils"
import {
  COMBAT_DEMO_PLAN_ID,
  COMBAT_DEMO_SETTING_ID,
  loadPlayableWikiAdventureRuntime,
} from "@/lib/wiki-adventures/local-runtime"
import { startWikiAdventure } from "@/lib/wiki-adventures/start"

/**
 * Starts a fresh browser Combat Demo (Last Stand in the Forgotten Temple) with the player
 * controlling all four level-3 heroes directly.
 */
export async function startCombatDemo() {
  const { userId } = await auth()
  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent(COMBAT_DEMO_START_HREF)}`)
  }

  await assertBudget()

  const party = combatDemoParty()
  const { artifacts, contentRef } = await loadPlayableWikiAdventureRuntime(
    COMBAT_DEMO_SETTING_ID,
    COMBAT_DEMO_PLAN_ID
  )

  // Save each skirmish hero under a dedicated key so campaign characters are never overwritten.
  const players = await Promise.all(
    party.map(async (sheet) => {
      const characterId = `characters/${userId}/skirmish-${sheet.id}.json`
      await updateJsonOnS3(characterId, sheet)
      return { userId, characterId }
    })
  )

  const adventureId = await convex.mutation(api.adventure.createAdventure, {
    planId: COMBAT_DEMO_PLAN_ID,
    settingId: COMBAT_DEMO_SETTING_ID,
    ownerId: userId,
    runType: "campaign",
    playerIds: [userId],
    players,
    status: "waitingForPlayers",
    title: COMBAT_DEMO_TITLE,
    startedAt: Date.now(),
    contentRef,
    currentEncounterId: artifacts.manifest.startEncounterId,
    adventureSummaryMarkdown: artifacts.manifest.summary,
  })

  await startWikiAdventure({
    _id: adventureId,
    settingId: COMBAT_DEMO_SETTING_ID,
    planId: COMBAT_DEMO_PLAN_ID,
    players,
  })

  redirect(`/play/${adventureId}`)
}
