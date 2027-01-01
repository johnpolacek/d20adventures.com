import { clonePartyPack, isPartyPackEmpty, type PartyPack } from "@d20/gm-core/sheet/party-pack"
import { isName } from "@d20/gm-core/story/knowledge"
import { carriedCompanionRelationships, mergeRelationships } from "@d20/gm-core/story/relationships"
import { carryWorldState, isWorldStateEmpty, mergeWorldState, type WorldFlagDecl, type WorldState } from "@d20/gm-core/story/world-state"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import type { Pack } from "./game"
import type { Save } from "./store"

// Story memory: what happened in the adventures a playthrough has already finished, carried into the next one. A
// chapter is cut from what the finished save already holds, so no model is asked for a recap.
export type Chapter = {
  adventureId: string
  title: string
  // The last scenes it passed through, which say how it ended.
  ending: string
  heroes: { id: string; name: string }[]
  // The end of the GM's own running summary.
  summary: string
  // Threads left open, as "Title: text".
  open: string[]
  // What its heroes learned, each with the heroes who know it. Saves from before the ledger have none.
  known?: { text: string; knownBy: string[] }[]
  // Engine-owned world state carried forward (dead NPCs, carryToNext flags, faction standing, NPC attitudes).
  worldState?: WorldState
  partyName?: string
  // Shared party pack carried forward from the end of this chapter.
  partyPack?: PartyPack
}
const SUMMARY = 1200
const THREADS = 4
const THREAD = 220
const KNOWN = 12

// The last whole paragraphs that fit, or the last whole sentences of a paragraph too long to fit.
function ending(text: string, limit: number) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
  const kept: string[] = []
  for (const p of paragraphs.reverse()) {
    if (kept.join("\n\n").length + p.length > limit) break
    kept.unshift(p)
  }
  if (kept.length) return kept.join("\n\n")
  const last = paragraphs[0] ?? ""
  const cut = last.slice(-limit)
  const sentence = cut.search(/(?<=[.!?])\s+\S/)
  return (sentence >= 0 ? cut.slice(sentence) : cut).trim()
}
const clip = (text: string, limit: number) => (text.length <= limit ? text : `${text.slice(0, limit).replace(/\s+\S*$/, "")}…`)

export function chapterOf(save: Save, worldFlags?: Record<string, WorldFlagDecl>): Chapter {
  const turns = [...save.turns].sort((a, b) => a.order - b.order)
  const last = turns.find((t) => t._id === save.adventure.currentTurnId) ?? turns.at(-1)
  const scenes = turns.map((t) => t.title).filter((title, i, all) => title !== all[i - 1])
  const resolved = new Set(save.adventure.resolvedThreadIds)
  const open = (save.adventure.openThreads as { id: string; title?: string; text?: string }[]).filter((t) => !resolved.has(t.id) && (t.title || t.text))
  const heroes = (last?.characters ?? []).filter((c) => c.type === "pc").map((c) => ({ id: c.id, name: c.name }))
  const known = (save.adventure.knowledge ?? [])
    .filter((f) => !isName(f))
    .map((f) => ({ text: f.text, knownBy: f.knownBy.filter((k) => heroes.some((h) => h.id === k)) }))
    .filter((f) => f.knownBy.length)
    .slice(-KNOWN)
  const carried = carryWorldState(save.adventure.worldState, worldFlags)
  const carriedPack = !isPartyPackEmpty(save.adventure.partyPack) ? clonePartyPack(save.adventure.partyPack) : undefined
  return {
    adventureId: save.adventure.planId,
    title: save.adventure.title,
    ending: scenes.slice(-3).join(", then "),
    heroes,
    summary: ending(save.adventure.adventureSummaryMarkdown ?? "", SUMMARY),
    open: open.slice(-THREADS).map((t) => clip([t.title, t.text].filter(Boolean).join(": "), THREAD)),
    ...(known.length ? { known } : {}),
    ...(!isWorldStateEmpty(carried) ? { worldState: carried } : {}),
    ...(save.adventure.partyName ? { partyName: save.adventure.partyName } : {}),
    ...(carriedPack ? { partyPack: carriedPack } : {}),
  }
}

/** Take the latest non-empty Party Pack from prior chapters to seed the next adventure in a campaign. */
export function seedPartyPackFromChapters(story: Chapter[] | undefined): PartyPack | undefined {
  if (!story?.length) return undefined
  for (let i = story.length - 1; i >= 0; i--) {
    const pack = story[i].partyPack
    if (pack && !isPartyPackEmpty(pack)) return clonePartyPack(pack)
  }
  return undefined
}

/** Merge carried world state from prior chapters oldest-to-newest to seed the next adventure in a campaign. */
export function seedWorldStateFromChapters(story: Chapter[] | undefined): WorldState | undefined {
  if (!story?.length) return undefined
  let seeded: WorldState | undefined
  for (const chapter of story) {
    if (!chapter.worldState || isWorldStateEmpty(chapter.worldState)) continue
    seeded = mergeWorldState(seeded, chapter.worldState)
  }
  return seeded && !isWorldStateEmpty(seeded) ? seeded : undefined
}

// What a chapter's heroes learned. With `hero`, only what that hero knows. For the GM, each fact with who knows it.
function knownNote(c: Chapter, hero?: string) {
  const names = (ids: string[]) => ids.map((id) => c.heroes.find((h) => h.id === id)?.name ?? id).join(", ")
  const facts = (c.known ?? []).filter((f) => !hero || f.knownBy.includes(hero))
  if (!facts.length) return ""
  return hero
    ? `What ${names([hero])} learned there: ${facts.map((f) => f.text).join(" | ")}`
    : `What its heroes learned, with who knows it: ${facts.map((f) => `${f.text} (${names(f.knownBy)})`).join(" | ")}`
}

// The story so far as the GM reads it, or nothing. With `hero`, only the chapters that hero lived and what that hero
// learned in them: a prompt written from one hero's side must not hand them what happened to others.
export function storyNote(story: Chapter[] | undefined, hero?: string): string {
  const chapters = (story ?? []).filter((c) => !hero || c.heroes.some((h) => h.id === hero))
  if (!chapters.length) return ""
  const told = chapters.map((c, i) =>
    [
      `${i + 1}. ${c.title}. Its last scenes: ${c.ending}. Heroes: ${c.heroes.map((h) => h.name).join(", ") || "none"}.`,
      c.summary,
      c.open.length ? `Left open: ${c.open.join(" | ")}` : "",
      knownNote(c, hero),
    ]
      .filter(Boolean)
      .join("\n")
  )
  return `THE STORY SO FAR. The adventures this playthrough has already finished, oldest first. They are settled fact. Where this adventure's notes assume something else about those events, what is written here wins, and the notes' details change to fit. A hero knows only a chapter that names them. The other heroes know none of it until the story shows them being told.\n\n${told.join("\n\n")}`
}

// The adventure's premise with the story so far added, which is how every prompt that carries one gets the other.
export const premiseWithStory = (premise: string | undefined, story: Chapter[] | undefined, hero?: string) => [premise?.trim(), storyNote(story, hero)].filter(Boolean).join("\n\n") || undefined

// What an NPC's turn reads in place of the story so far: who played each adventure, for the notes that turn on it. The
// rest is what the heroes lived, some of it in private. Silas once read what Lyra had learned behind his back.
const playedNote = (story: readonly Chapter[]) =>
  `ADVENTURES PLAYED BEFORE THIS ONE, with the heroes who played them: ${story.map((c) => `${c.title} (${c.heroes.map((h) => h.name).join(", ") || "none here"})`).join(", ")}. This is for reading the notes by. An NPC knows of it only what the notes say they know, or what the story shows them being told.`

export function withStory(pack: Pack, story: Chapter[] | undefined, partyName?: string): Pack {
  if (!story?.length) return pack
  const relationships = mergeRelationships(pack.artifacts.manifest.relationships, carriedCompanionRelationships(story, partyName))
  const manifest = {
    ...pack.artifacts.manifest,
    premise: premiseWithStory(pack.artifacts.manifest.premise, story),
    npcPremise: [pack.artifacts.manifest.premise?.trim(), playedNote(story)].filter(Boolean).join("\n\n"),
    ...(relationships?.length ? { relationships } : {}),
  }
  return { ...pack, artifacts: { ...pack.artifacts, manifest } }
}

// The chapters a new game opens with: the finished save's own, and one for the adventure it holds. Only a finished
// adventure hands its story on, and only to the adventure it names as next.
export function storyInto(
  plan: string,
  before: Save | null,
  next: string | undefined,
  worldFlags?: Record<string, WorldFlagDecl>
): Chapter[] | undefined {
  if (!before || before.adventure.status !== "completed" || next !== plan) return undefined
  return [...(before.story ?? []), chapterOf(before, worldFlags)]
}

// A hero who goes on keeps what they held: narrative equipment, purse (`copper`), and carried backpack (`pack`) carry
// into the next adventure alongside the shared Party Pack. Wounds, conditions, and dried poison coatings stay behind,
// since time passes between adventures.
export function carryGear(characters: TurnCharacter[], before: Save): PartyPack | undefined {
  const turns = [...before.turns].sort((a, b) => a.order - b.order)
  const last = turns.find((t) => t._id === before.adventure.currentTurnId) ?? turns.at(-1)
  const name = (item: { name: string }) => item.name.trim().toLowerCase()
  for (const c of characters) {
    const was = c.type === "pc" ? last?.characters.find((p) => p.type === "pc" && p.id === c.id) : undefined
    if (!was) continue
    const held = structuredClone(was.equipment ?? [])
    c.equipment = [...held, ...(c.equipment ?? []).filter((item) => !held.some((h) => name(h) === name(item)))]
    if (c.sheet && was.sheet) {
      const nextSheet = { ...c.sheet }
      if (was.sheet.copper !== undefined) nextSheet.copper = was.sheet.copper
      if (was.sheet.pack?.length) nextSheet.pack = structuredClone(was.sheet.pack)
      // Weapon coatings dry out between adventures.
      delete nextSheet.coated
      c.sheet = nextSheet
    }
  }
  return !isPartyPackEmpty(before.adventure.partyPack) ? clonePartyPack(before.adventure.partyPack) : undefined
}
