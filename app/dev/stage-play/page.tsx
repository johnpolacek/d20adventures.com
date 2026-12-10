// Dev-only: the play screen (apps/desktop/src/stage-play.tsx, which the desktop app and the website's /play page both
// show) stepped through the opening of The Midnight Summons from a saved game, a save at a time: Thalbern hides in the
// ferns, the Owlbear comes out of the tree line, moves about, and moves on. No Convex and no model.
//
//   /dev/stage-play?step=2
//
// Gated to development: notFound() elsewhere.

import { journalOf } from "@d20/gm-core/story/journal-book"
import { notFound } from "next/navigation"
import type { Save } from "@/apps/desktop/runtime/store"
import { isDev } from "@/lib/auth-utils"
import { cityMapFor } from "@/lib/citymap"
import { loadLocalWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import saved from "./midnight-save.json"
import { StagePlayMock } from "./stage-play-mock"

export default async function StagePlayPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (!isDev()) notFound()
  const { step } = await searchParams
  // The journal as a host makes it, on the server from the adventure's content and the saved game.
  const save = saved as unknown as Save
  const { artifacts } = loadLocalWikiAdventureRuntime(save.adventure.settingId, save.adventure.planId)
  const journal = journalOf({ artifacts, cityMap: cityMapFor(save.adventure.planId) }, { turns: save.turns, worldState: save.adventure.worldState })
  return <StagePlayMock start={Number(step ?? 0) || 0} journal={journal} />
}
