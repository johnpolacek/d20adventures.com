"use client"

import type { JournalData } from "@d20/gm-core/story/journal-book"
import { useEffect, useState } from "react"
import { loadJournal } from "@/app/_actions/journal"
import type { Id } from "@/convex/_generated/dataModel"

/**
 * A game's journal on the website, asked of the server once for each turn and each change of the world, never on a
 * timer. `changed` is what the live table says moved: the current turn and the world state. Null until it comes.
 */
export function useJournal(adventureId: string, changed: { turnId?: string; worldState?: unknown } | null): JournalData | null {
  const [journal, setJournal] = useState<{ adventureId: string; data: JournalData | null } | null>(null)
  const key = changed?.turnId ? `${changed.turnId}:${JSON.stringify(changed.worldState ?? {})}` : null
  useEffect(() => {
    if (!key) return
    let live = true
    loadJournal(adventureId as Id<"adventures">)
      .then((data) => live && setJournal({ adventureId, data }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [adventureId, key])
  return journal?.adventureId === adventureId ? journal.data : null
}
