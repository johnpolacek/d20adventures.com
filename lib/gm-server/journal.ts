import type { JournalData } from "@d20/gm-core/story/journal-book"
import { journalOf } from "@d20/gm-core/story/journal-book"
import type { SplitPartyState } from "@d20/gm-core/story/split-party"
import type { WorldState } from "@d20/gm-core/story/world-state"
import { cityMapFor } from "@/lib/citymap"
import { isPlayableLocalWikiAdventure, loadPlayableWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import { serverStore } from "./store"

/**
 * The player's journal of a game whose adventure the website has, from its turns and world state. Worked out on the
 * server, beside the content, so the browser gets only what the party has found (@d20/gm-core/story/journal-book).
 * Null for an adventure the website does not have, such as a creator's own hosted from the desktop app.
 */
export async function adventureJournal(
  adventure: { _id: string; settingId: string; planId: string; worldState?: Partial<WorldState>; splitParty?: SplitPartyState },
  options?: { viewerHeroId?: string }
): Promise<JournalData | null> {
  if (!isPlayableLocalWikiAdventure(adventure.settingId, adventure.planId)) return null
  const [{ artifacts }, turns] = await Promise.all([loadPlayableWikiAdventureRuntime(adventure.settingId, adventure.planId), serverStore.getTurns({ adventureId: adventure._id })])
  return journalOf(
    { artifacts, cityMap: cityMapFor(adventure.planId) },
    {
      turns,
      worldState: adventure.worldState,
      ...(adventure.splitParty ? { splitParty: adventure.splitParty } : {}),
      ...(options?.viewerHeroId ? { viewerHeroId: options.viewerHeroId } : {}),
    }
  )
}
