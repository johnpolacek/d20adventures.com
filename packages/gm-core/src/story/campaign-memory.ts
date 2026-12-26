import { isName, type KnownFact } from "./knowledge"
import type { WorldFlagDecl, WorldState } from "./world-state"

/** Minimal prior-adventure chapter shape, matching desktop story chapters without importing runtime modules. */
export type CampaignChapter = {
  adventureId: string
  title: string
  ending: string
  heroes: readonly { id: string; name: string }[]
  summary: string
  open: readonly string[]
  known?: readonly { text: string; knownBy: readonly string[] }[]
}

export type CampaignMemoryInput = {
  /** Viewer character id. Strict privacy: only chapters and facts visible to this viewer can be recalled. */
  viewerId: string
  /** Current question, action, or scene entity names used to trigger relevant memories. */
  query: string
  /** Names of characters/places currently present, giving light contextual recall when mentioned. */
  presentNames?: readonly string[]
  /** Prior completed adventures in this campaign. */
  chapters?: readonly CampaignChapter[]
  /** Current adventure's recorded facts ledger. */
  knowledge?: readonly KnownFact[]
  /** Current adventure's world state flags. */
  worldState?: Partial<Pick<WorldState, "flags">>
  /** Authored world flag journal lines (from adventure manifest). */
  worldFlags?: Readonly<Record<string, WorldFlagDecl>>
  /** Maximum number of recalled memory snippets to return (default 5). */
  limit?: number
  /** Maximum total character budget for the returned snippets (default 900). */
  maxChars?: number
}

export type RecalledMemory = {
  source: "knowledge" | "journal" | "chapter"
  text: string
  score: number
}

const STOP_WORDS = new Set([
  "about", "after", "again", "against", "almost", "along", "already", "also", "always", "among",
  "another", "around", "asked", "asking", "because", "before", "behind", "below", "beside", "between",
  "cannot", "could", "doing", "every", "first", "found", "from", "going", "happened", "have", "having",
  "here", "into", "just", "know", "known", "knows", "like", "look", "looking", "make", "might", "more",
  "most", "much", "need", "never", "next", "nothing", "only", "other", "over", "really", "right",
  "said", "same", "should", "since", "some", "someone", "something", "still", "such", "take", "tell",
  "than", "that", "their", "them", "then", "there", "these", "they", "thing", "think", "this", "those",
  "through", "told", "under", "until", "very", "want", "well", "were", "what", "when", "where", "which",
  "while", "will", "with", "without", "would", "your",
])

function isWordChar(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
}

/** Pure ASCII word tokenizer (zero regexes, keeps gm-core regex-check clean). */
export function tokenizeTerms(text: string): string[] {
  const tokens: string[] = []
  let start = -1
  for (let i = 0; i <= text.length; i++) {
    const ok = i < text.length && isWordChar(text.charCodeAt(i))
    if (ok && start === -1) start = i
    else if (!ok && start !== -1) {
      const word = text.slice(start, i).toLowerCase()
      if (word.length >= 4 && !STOP_WORDS.has(word)) tokens.push(word)
      start = -1
    }
  }
  return tokens
}

function splitSentences(text: string): string[] {
  const out: string[] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = i + 1 < text.length ? text[i + 1] : " "
    if ((ch === "." || ch === "!" || ch === "?" || ch === "\n") && (next === " " || next === "\n" || next === "\r" || next === "\t" || i + 1 === text.length)) {
      const part = text.slice(start, i + 1).trim()
      if (part.length >= 12) out.push(part)
      start = i + 1
    }
  }
  const tail = text.slice(start).trim()
  if (tail.length >= 12) out.push(tail)
  return out
}

function scoreOverlap(candidate: string, queryTerms: ReadonlySet<string>, contextTerms: ReadonlySet<string>): number {
  const words = new Set(tokenizeTerms(candidate))
  if (!words.size) return 0
  let queryHits = 0
  for (const term of queryTerms) if (words.has(term)) queryHits++
  if (queryHits === 0) return 0
  let contextHits = 0
  for (const term of contextTerms) if (words.has(term)) contextHits++
  // Strongly prioritize direct query matches; reward multi-term entity matches and present-scene relevance.
  return queryHits * 3 + (queryHits >= 2 ? 2 : 0) + Math.min(2, contextHits)
}

/**
 * Deterministically recalls only the viewer-safe campaign facts relevant to `query` (0 ms, no LLM tool hops).
 * Strictly enforces viewer boundaries: only facts whose `knownBy` includes `viewerId`, chapters where `viewerId`
 * was a hero, and authored public journal lines for active world flags.
 */
export function recallCampaignMemory(input: CampaignMemoryInput): RecalledMemory[] {
  const queryTerms = new Set(tokenizeTerms(input.query))
  if (!queryTerms.size) return []
  const contextTerms = new Set(tokenizeTerms((input.presentNames ?? []).join(" ")))
  const limit = input.limit ?? 5
  const maxChars = input.maxChars ?? 900

  const candidates: Array<RecalledMemory & { order: number }> = []
  let order = 0
  const seen = new Set<string>()
  const add = (source: RecalledMemory["source"], raw: string, boost = 0) => {
    const text = raw.trim()
    if (!text) return
    const key = text.toLowerCase()
    if (seen.has(key)) return
    const base = scoreOverlap(text, queryTerms, contextTerms)
    if (base <= 0) return
    seen.add(key)
    candidates.push({ source, text, score: base + boost, order: order++ })
  }

  // 1. Current adventure knowledge facts visible to this viewer (excluding internal name-* records).
  for (const fact of input.knowledge ?? []) {
    if (isName(fact)) continue
    if (!fact.knownBy.includes(input.viewerId)) continue
    add("knowledge", fact.text, 1)
  }

  // 2. Authored player-facing journal lines for settled world flags (never GM notes).
  const flags = input.worldState?.flags
  if (flags && input.worldFlags) {
    for (const [flagId, decl] of Object.entries(input.worldFlags)) {
      if (!decl.journal || !(flagId in flags)) continue
      const val = flags[flagId]
      const line = decl.journal[String(val)]
      if (line) add("journal", line, 1)
    }
  }

  // 3. Prior finished chapters that this viewer actually lived through.
  for (const chapter of input.chapters ?? []) {
    if (!chapter.heroes.some((h) => h.id === input.viewerId)) continue
    for (const fact of chapter.known ?? []) {
      if (!fact.knownBy.includes(input.viewerId)) continue
      add("chapter", `[${chapter.title}] ${fact.text}`, 1)
    }
    for (const thread of chapter.open ?? []) {
      add("chapter", `[${chapter.title}] ${thread}`, 0)
    }
    for (const sentence of splitSentences(chapter.summary ?? "")) {
      add("chapter", `[${chapter.title}] ${sentence}`, 0)
    }
  }

  // Sort by highest relevance score first, breaking ties toward newer records.
  candidates.sort((a, b) => b.score - a.score || b.order - a.order)

  const out: RecalledMemory[] = []
  let used = 0
  for (const item of candidates) {
    if (out.length >= limit) break
    if (out.length > 0 && used + item.text.length > maxChars) continue
    out.push({ source: item.source, text: item.text, score: item.score })
    used += item.text.length
  }
  return out
}
