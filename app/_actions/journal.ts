"use server"

import { auth } from "@clerk/nextjs/server"
import { viewerScope } from "@d20/gm-core/host/private-view"
import type { JournalData } from "@d20/gm-core/story/journal-book"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureReadAccess } from "@/lib/adventure-access"
import { adventureJournal } from "@/lib/gm-server/journal"

// The quest journal and lore book of a game the player is at, the site's own or one hosted from the desktop app. The
// stage asks again as each turn comes. It reads only and calls no model.
export async function loadJournal(adventureId: Id<"adventures">): Promise<JournalData | null> {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")
  const { adventure } = await assertAdventureReadAccess(userId, adventureId)
  const scope = viewerScope(adventure as Parameters<typeof viewerScope>[0], null, userId)
  const splitKeys = (adventure as { splitParty?: { heroEncounters?: Record<string, string> } }).splitParty?.heroEncounters
  const viewerHeroId = !scope.observer && scope.mine.size > 0 ? ([...scope.mine].find((id) => splitKeys && id in splitKeys) ?? [...scope.mine][0]) : undefined
  return adventureJournal(adventure as Parameters<typeof adventureJournal>[0], { viewerHeroId })
}
