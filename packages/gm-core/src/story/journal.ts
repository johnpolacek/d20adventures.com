// What the player's journal shows beside the story: the quest in hand with what the world has settled, and the realm's
// lore book. Plain data, made by the hosts from the save and the content and drawn by @d20/ui. Nothing here holds a
// secret: an entry the party has not found carries no title and no text.

import type { ApprovalBand } from "./companions"
import type { FactionTier } from "./world-state"

/** Whether a settled fact went the party's way, for its mark in the ledger. */
export type QuestFactTone = "good" | "ill" | "plain"

/**
 * One settled fact, in a sentence a player reads: a scene reached, someone who fell, a flag the story set.
 * Never a raw flag key or id.
 */
export type QuestFact = {
  id: string
  kind: "milestone" | "fallen" | "outcome"
  text: string
  /** Where it was settled, as the story names the place or scene. */
  at?: string
  tone?: QuestFactTone
}

/** A faction's standing with the party: its score from -100 to 100, the tier that score sits in, and what that means. */
export type QuestStanding = {
  id: string
  name: string
  score: number
  tier: FactionTier
  /** The tier in a short sentence, such as "They watch you closely." */
  disposition: string
}

/** A companion's approval standing with the party, shown in the journal UI. */
export type QuestCompanionStanding = {
  id: string
  name: string
  score: number
  band: ApprovalBand
  disposition: string
  status: "active" | "camp" | "departed"
}

/** An adventure of the campaign already finished, oldest first. */
export type QuestChapter = {
  id: string
  title: string
  summary?: string
}

export type QuestJournal = {
  /** The adventure's title. */
  title: string
  /** The part of the adventure the party is in, where it has parts. */
  chapter?: string
  /** What the party is about now. Absent before the story has given them anything to do. */
  objective?: { title: string; text?: string }
  /** What has been settled, oldest first. Empty on the first turn. */
  facts: QuestFact[]
  /** Every faction the adventure names, the ones the party has moved first. */
  standings: QuestStanding[]
  /** Recruited companions and their current approval scores/bands. */
  companions?: QuestCompanionStanding[]
  /** The adventures finished before this one. */
  chapters?: QuestChapter[]
}

export const LORE_CATEGORIES = ["history", "faith", "factions", "places", "people"] as const
export type LoreCategory = (typeof LORE_CATEGORIES)[number]

export const LORE_CATEGORY_NAMES: Record<LoreCategory, string> = {
  history: "History",
  faith: "Faith",
  factions: "Factions",
  places: "Places",
  people: "People",
}

/** A run of reading text: plain, or a name set in bold. */
export type LoreInline = string | { bold: string }

export type LoreBlock = { kind: "paragraph"; text: LoreInline[] } | { kind: "heading"; text: string } | { kind: "list"; items: LoreInline[][] }

/** An entry the party may read. */
export type KnownLore = {
  id: string
  category: LoreCategory
  title: string
  /** The heading it sits under in the index, such as "The Great Houses of Kordavos". */
  group?: string
  /** One line under the title. */
  summary?: string
  body: LoreBlock[]
  locked?: false
}

/** A place or person of this adventure the party has not found. It says only that something is there. */
export type LockedLore = {
  id: string
  category: LoreCategory
  locked: true
}

export type LoreEntry = KnownLore | LockedLore
