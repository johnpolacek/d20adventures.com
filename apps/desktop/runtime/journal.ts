import { type JournalData, type JournalProgress, journalOf } from "@d20/gm-core/story/journal-book"
import type { QuestChapter } from "@d20/gm-core/story/journal"
import type { Pack, Packs } from "./game"
import type { Chapter } from "./story"

// The player's journal for a game this app holds the content of: a local save, or a hosted game the app hosts. Worked
// out here, beside the content, so the window gets only what the party has found (@d20/gm-core/story/journal-book).

type Game = {
  adventure: { planId: string; worldState?: JournalProgress["worldState"]; splitParty?: JournalProgress["splitParty"] }
  turns: JournalProgress["turns"]
  story?: Chapter[]
}

// The adventures finished before, each with its teaser, which the adventure list shows anyone before they play it.
const chaptersOf = (story: Chapter[] | undefined, packs: Packs): QuestChapter[] =>
  (story ?? []).map((ch) => {
    const teaser = packs[ch.adventureId]?.artifacts.manifest.teaser
    return { id: ch.adventureId, title: ch.title, ...(teaser ? { summary: teaser } : {}) }
  })

/** The journal of a game, or null when this app does not have its adventure. */
export function gameJournal(game: Game | null | undefined, packs: Packs, viewerHeroId?: string): JournalData | null {
  const pack: Pack | undefined = game ? packs[game.adventure.planId] : undefined
  if (!game || !pack) return null
  return journalOf(
    { artifacts: pack.artifacts, cityMap: pack.cityMap },
    {
      turns: game.turns,
      worldState: game.adventure.worldState,
      chapters: chaptersOf(game.story, packs),
      ...(game.adventure.splitParty ? { splitParty: game.adventure.splitParty } : {}),
      ...(viewerHeroId ? { viewerHeroId } : {}),
    }
  )
}
