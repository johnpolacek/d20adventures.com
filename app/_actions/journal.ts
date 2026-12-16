"use server"

import { auth } from "@clerk/nextjs/server"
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
  return adventureJournal(adventure as Parameters<typeof adventureJournal>[0])
}
