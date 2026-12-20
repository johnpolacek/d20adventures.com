// Decisions StagePlay makes about its own state, kept pure so they can be tested apart from React.

import type { TurnRecord } from "@d20/gm-core"
import { storyParagraphs, type StoryParagraph } from "@d20/gm-core/story/render"
import type { WorldState } from "@d20/gm-core/story/world-state"

type TimedTurn = Pick<TurnRecord, "_id" | "order" | "previousClockSeconds">

// The new turn may still be narrating the old scene. Keep the clock that was
// on screen until the cut, including when replaying that scene much later.
export function stageSeconds(turns: readonly TimedTurn[], shown: TimedTurn, currentTurnId: string, seconds: number) {
  if (shown._id === currentTurnId) return seconds
  // Old saves lack a snapshot. Fall back to the set's authored light.
  return turns.find(t => t.order === shown.order + 1)?.previousClockSeconds ?? 0
}

export type Panel = "journal" | "chat" | "settings" | "map" | "floor" | "feedback" | "party" | "pack" | "merchant" | "shortcuts"

// AI heroes have seats just like human heroes. An NPC only joins the roster through recruitment.
export function partyMenu<T extends { id: string; type?: string }>(characters: readonly T[], world?: Partial<WorldState>) {
  const members = characters.filter((c) => {
    if (c.type === "pc") return true
    const companion = world?.companions?.[c.id]
    return c.type === "npc" && companion?.active && !companion.departed && !world?.deadNpcs?.[c.id]
  })
  const solo = members.length === 1 && members[0].type === "pc" ? members[0] : undefined
  return { members, solo, label: solo ? "Hero" : "Party" }
}

/**
 * What a reply being written belongs to: the round in play and the hero who acts in it. A past round read again never
 * changes it, so a draft survives reading back.
 */
export function replyKey<T extends { _id: string }>(view: { live?: T; past?: T }, actorOf: (turn: T) => { id: string } | undefined): string {
  const live = view.live
  return live ? `${live._id}:${actorOf(live)?.id ?? ""}` : ""
}

/**
 * The panel still open. The merchant's wares and the city map close once the game has no merchant or map to show,
 * since a panel left open with nothing in it keeps the stage's own keys (H and 1 to 9) quiet.
 */
export function livePanel(open: Panel | null, has: { merchant: boolean; map: boolean; floor?: boolean }): Panel | null {
  if (open === "merchant" && !has.merchant) return null
  if (open === "map" && !has.map) return null
  if (open === "floor" && !has.floor) return null
  return open
}

/** A value StagePlay keeps for one adventure, such as the last chat line read or an ending's rating sent. */
export type PerAdventure<T> = { adventureId: string | null; value: T }

/** The value kept for this adventure, or null when it was kept for another. */
export function forAdventure<T>(kept: PerAdventure<T> | null, adventureId: string | null): T | null {
  return kept && kept.adventureId === adventureId ? kept.value : null
}

/** What the journal has shown: the quest's facts and objective, and the lore entries found, each by a key. */
export type JournalSeen = { quests: string[]; lore: string[] }

type JournalShown = {
  quests?: { objective?: { title: string; text?: string }; facts: readonly { id: string }[] }
  lore?: readonly { id: string; locked?: boolean }[]
}

/** The keys of what the journal shows now. A locked lore entry is not shown, so it counts only once found. */
export function journalSeen(journal: JournalShown | null | undefined): JournalSeen {
  const q = journal?.quests
  return {
    quests: [...(q?.objective ? [`objective:${q.objective.title}:${q.objective.text ?? ""}`] : []), ...(q?.facts ?? []).map((f) => f.id)],
    lore: (journal?.lore ?? []).filter((e) => !e.locked).map((e) => e.id),
  }
}

/** Whether each tab has something the player has not seen there since it was last open. */
export function journalUnread(now: JournalSeen, read: JournalSeen | null): { quests: boolean; lore: boolean } {
  if (!read) return { quests: false, lore: false }
  const has = (all: string[], seen: string[]) => all.some((k) => !seen.includes(k))
  return { quests: has(now.quests, read.quests), lore: has(now.lore, read.lore) }
}

/**
 * What the player has read after this render: everything, the first time the journal is known, since what is there on
 * load is read; then each tab's keys while that tab is open. The same object back when nothing changed.
 */
export function readJournal(read: JournalSeen | null, now: JournalSeen, viewing: "quests" | "lore" | null): JournalSeen {
  if (!read) return now
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((k, i) => k === b[i])
  if (viewing === "quests" && !same(read.quests, now.quests)) return { ...read, quests: now.quests }
  if (viewing === "lore" && !same(read.lore, now.lore)) return { ...read, lore: now.lore }
  return read
}

// The dock repeats the words Stage has already shown. Use the same paragraph mask
// as playback, including when another player's parallel turn has just finished.
export function recentStory(
  paragraphs: readonly StoryParagraph[],
  relevant?: readonly boolean[],
  closing = 0
) {
  return paragraphs
    .filter((p, i) => i >= closing && relevant?.[i] !== false && p.beats[0]?.kind !== "reply" && p.text.trim())
    .flatMap(({ text, beats }) => {
      const speaker = beats.find((b) => b.kind === "line")?.speaker
      // Stage groups a gesture and its following quotation. Only label the spoken words.
      if (speaker && beats[0].kind === "action") {
        return [{ text: beats[0].text, speaker: undefined }, { text: storyParagraphs(beats.slice(1))[0].text, speaker }]
      }
      return [{ text, speaker }]
    })
}
