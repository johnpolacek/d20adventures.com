import type { CityMap } from "../citymap"
import type { RuntimeArtifacts, RuntimeEncounter } from "../wiki-adventures/types"
import { APPROVAL_DISPOSITIONS, approvalBand } from "./companions"
import type { KnownLore, LockedLore, LoreBlock, LoreEntry, QuestChapter, QuestCompanionStanding, QuestFact, QuestJournal, QuestStanding } from "./journal"
import { heroJournalScope, type SplitPartyState } from "./split-party"
import { type FactionTier, factionTier, normalizeWorldState, type WorldState } from "./world-state"

// The player's journal, worked out from the adventure's content and how far the party has come. Pure. The hosts run it
// where the content is, the desktop runtime or the website's server, and send the client only what it returns.
//
// Nothing here reads a GM note, a secret, an NPC's behavior or limits, or a scene the party has not reached:
// - Quest facts: places reached (the map's or location's name), who fell (the name the turn showed), and flags set,
//   each read through the flag's authored `journal` line. A flag with no line stays out.
// - The objective: the current encounter's authored `objective`, a player-facing sentence.
// - Standings: the declared factions' names and the party's scores.
// - Lore: the setting's lore book (public), places the party has stood in, and people it has seen, as the turns showed
//   them (name, race, archetype, appearance, which the character card shows already). The rest are locked: an opaque
//   id and a category, no title, no text.

/** The content the journal reads: one adventure's compiled runtime and the map its encounters stand on. */
export type JournalContent = {
  artifacts: Pick<RuntimeArtifacts, "manifest" | "encounters" | "graph" | "lore"> & {
    entities: Pick<RuntimeArtifacts["entities"], "locations" | "npcProfiles">
  }
  cityMap?: Pick<CityMap, "id" | "name" | "landmarks" | "districts">
}

type SeenCharacter = { id: string; name: string; type?: string; race?: string; archetype?: string; appearance?: string; master?: unknown }

/** How far the party has come: its turns (any order), the adventure's world state, and the adventures finished before. */
export type JournalProgress = {
  turns: ReadonlyArray<{ encounterId: string; order: number; characters: ReadonlyArray<SeenCharacter> }>
  worldState?: Partial<WorldState>
  chapters?: QuestChapter[]
  /** When split-party state is active, scopes the journal strictly to this hero's visited encounters, flags, and NPCs. */
  viewerHeroId?: string
  splitParty?: SplitPartyState
}

export type JournalData = { quests: QuestJournal; lore: LoreEntry[] }

/** What a faction's tier means to the party, in a short sentence. */
export const DISPOSITIONS: Record<FactionTier, string> = {
  hostile: "They want you gone.",
  wary: "They watch you closely.",
  neutral: "They have no quarrel with you yet.",
  friendly: "They think well of you.",
  allied: "They count you among their own.",
}

// The encounters reached, oldest first, each once. Scoped per hero when splitParty + viewerHeroId are given.
function reached(progress: JournalProgress): string[] {
  const scope = heroJournalScope(progress.splitParty, progress.viewerHeroId)
  if (scope.visitedEncounters) {
    const out: string[] = []
    for (const id of progress.splitParty?.heroVisitedEncounters[progress.viewerHeroId ?? ""] ?? []) {
      if (!out.includes(id)) out.push(id)
    }
    if (scope.activeEncounterId && !out.includes(scope.activeEncounterId)) out.push(scope.activeEncounterId)
    return out
  }
  const out: string[] = []
  for (const t of [...progress.turns].sort((a, b) => a.order - b.order)) if (!out.includes(t.encounterId)) out.push(t.encounterId)
  return out
}

// The encounters in the order the story meets them: from the start along its transitions, then any left over.
function storyOrder(content: JournalContent): RuntimeEncounter[] {
  const { encounters, graph, manifest } = content.artifacts
  const seen: string[] = []
  const queue = [manifest.startEncounterId]
  while (queue.length) {
    const id = queue.shift() as string
    if (seen.includes(id) || !encounters[id]) continue
    seen.push(id)
    for (const t of graph.encounterTransitions) if (t.fromEncounterId === id) queue.push(t.toEncounterId)
  }
  for (const id of Object.keys(encounters)) if (!seen.includes(id)) seen.push(id)
  return seen.map((id) => encounters[id])
}

type Place = { key: string; name: string; group?: string; summary?: string; text?: string }

// Where an encounter stands: its map landmark, else its location. None for an encounter on neither.
function placeOf(content: JournalContent, encounter: RuntimeEncounter | undefined): Place | null {
  if (!encounter) return null
  const map = content.cityMap
  const [mapId, landmarkId] = (encounter.landmarkId ?? "").split("/")
  const landmark = map && mapId === map.id ? map.landmarks.find((l) => l.id === landmarkId) : undefined
  const location = encounter.locationId ? content.artifacts.entities.locations[encounter.locationId] : undefined
  const text = location?.sections.summary?.trim() || location?.summary?.trim()
  if (landmark && map) {
    const district = landmark.district ? map.districts.find((d) => d.id === landmark.district)?.name : undefined
    return { key: `${map.id}/${landmark.id}`, name: landmark.name, group: map.name, ...(district && district !== landmark.name ? { summary: district } : {}), ...(text ? { text } : {}) }
  }
  if (location) return { key: `location/${location.id}`, name: location.title, ...(location.summary ? { summary: location.summary } : {}), ...(text ? { text } : {}) }
  return null
}

// "The Docks" reads as "the Docks" inside a sentence.
const inSentence = (name: string) => (name.startsWith("The ") ? `the ${name.slice(4)}` : name)

// The encounters that can set a flag, by any way the content gives.
function setsFlag(encounter: RuntimeEncounter, flag: string): boolean {
  if (encounter.settableFlags?.includes(flag)) return true
  if (encounter.onEnter?.setFlags && flag in encounter.onEnter.setFlags) return true
  if (encounter.onLeave?.some((l) => l.setFlags && flag in l.setFlags)) return true
  return encounter.transitions.some((t) => t.sets?.setFlags && flag in t.sets.setFlags)
}

function facts(content: JournalContent, progress: JournalProgress, path: string[]): QuestFact[] {
  const { encounters, manifest, entities } = content.artifacts
  const ws = normalizeWorldState(progress.worldState)
  // Each fact with where it falls: the index of the reached encounter, then its kind's rank, then its order within.
  const placed: { at: number; rank: number; within: number; fact: QuestFact }[] = []
  const placesSeen = new Set<string>()
  path.forEach((id, i) => {
    const encounter = encounters[id]
    if (!encounter) return
    const place = placeOf(content, encounter)
    const key = place?.key ?? `scene/${id}`
    if (placesSeen.has(key)) return
    placesSeen.add(key)
    placed.push({
      at: i,
      rank: 0,
      within: 0,
      fact: { id: `milestone:${key}`, kind: "milestone", text: place ? `Came to ${inSentence(place.name)}.` : `Reached “${encounter.title}”.`, at: encounter.title, tone: "plain" },
    })
  })
  for (const [npcId, dead] of Object.entries(ws.deadNpcs)) {
    const i = path.indexOf(dead.atEncounterId)
    if (i < 0) continue
    const name = dead.name || entities.npcProfiles[npcId]?.title
    if (!name) continue
    placed.push({ at: i, rank: 1, within: dead.round, fact: { id: `fallen:${npcId}`, kind: "fallen", text: `${name} fell.`, at: encounters[dead.atEncounterId]?.title, tone: "plain" } })
  }
  const scope = heroJournalScope(progress.splitParty, progress.viewerHeroId)
  for (const [flag, value] of Object.entries(ws.flags)) {
    if (scope.hiddenFlags?.has(flag)) continue
    const text = manifest.worldFlags?.[flag]?.journal?.[String(value)]
    if (!text) continue
    const i = path.findIndex((id) => encounters[id] && setsFlag(encounters[id], flag))
    if (scope.visitedEncounters && i < 0 && !scope.allowedFlags?.has(flag)) continue
    placed.push({ at: i, rank: 2, within: 0, fact: { id: `flag:${flag}`, kind: "outcome", text, ...(i >= 0 ? { at: encounters[path[i]].title } : {}) } })
  }
  return placed.sort((a, b) => a.at - b.at || a.rank - b.rank || a.within - b.within).map((p) => p.fact)
}

function standings(content: JournalContent, progress: JournalProgress): QuestStanding[] {
  const scores = normalizeWorldState(progress.worldState).factions
  const all = (content.artifacts.manifest.factions ?? []).map((f, i) => {
    const score = scores[f.id] ?? 0
    const tier = factionTier(score)
    return { i, standing: { id: f.id, name: f.name, score, tier, disposition: DISPOSITIONS[tier] } }
  })
  // The factions the party has moved first, the most moved first. The rest in the order the adventure names them.
  return all.sort((a, b) => Math.abs(b.standing.score) - Math.abs(a.standing.score) || a.i - b.i).map((s) => s.standing)
}

function companionStandings(content: JournalContent, progress: JournalProgress): QuestCompanionStanding[] {
  const ws = normalizeWorldState(progress.worldState)
  const ids = new Set([...Object.keys(ws.companions ?? {}), ...Object.keys(ws.approval ?? {})])
  const out: QuestCompanionStanding[] = []
  for (const id of ids) {
    if (ws.deadNpcs[id]) continue
    const comp = ws.companions?.[id]
    const score = ws.approval?.[id] ?? 0
    const band = approvalBand(score)
    const name = comp?.name ?? content.artifacts.entities.npcProfiles[id]?.title ?? id
    const status = comp?.departed ? "departed" : comp && !comp.active ? "camp" : "active"
    out.push({ id, name, score, band, disposition: APPROVAL_DISPOSITIONS[band], status })
  }
  return out.sort((a, b) => Math.abs(b.score) - Math.abs(a.score) || a.name.localeCompare(b.name))
}

/** The quest journal: the adventure, its part, the objective in hand, what is settled, and every faction's standing. */
export function questJournal(content: JournalContent, progress: JournalProgress): QuestJournal {
  const { manifest, encounters } = content.artifacts
  const path = reached(progress)
  const current = encounters[path[path.length - 1]]
  // A part is named only where the adventure has more than one.
  const parts = new Set(Object.values(encounters).flatMap((e) => (e.sectionTitle ? [e.sectionTitle] : [])))
  const chapter = parts.size > 1 ? current?.sectionTitle : undefined
  // The objective in hand: this scene's, or the last scene's that had one. An ending has none.
  const ending = current ? current.transitions.length === 0 : false
  const withObjective = current?.objective ? current : ending ? undefined : [...path].reverse().map((id) => encounters[id]).find((e) => e?.objective)
  const companions = companionStandings(content, progress)
  return {
    title: manifest.title,
    ...(chapter ? { chapter } : {}),
    ...(withObjective?.objective ? { objective: { title: withObjective.title, text: withObjective.objective } } : {}),
    facts: facts(content, progress, path),
    standings: standings(content, progress),
    ...(companions.length ? { companions } : {}),
    ...(progress.chapters?.length ? { chapters: progress.chapters } : {}),
  }
}

const paragraph = (text: string): LoreBlock => ({ kind: "paragraph", text: [text] })

/** The lore book: the setting's lore, then the adventure's places and people, those not yet found locked. */
export function loreBook(content: JournalContent, progress: JournalProgress): LoreEntry[] {
  const { encounters, entities } = content.artifacts
  const path = reached(progress)
  const order = storyOrder(content)

  // Places, in the order the party came to them, then the rest locked.
  const known = new Map<string, { place: Place; scenes: string[] }>()
  for (const id of path) {
    const place = placeOf(content, encounters[id])
    if (!place) continue
    const entry = known.get(place.key) ?? { place, scenes: [] }
    if (!entry.scenes.includes(encounters[id].title)) entry.scenes.push(encounters[id].title)
    known.set(place.key, entry)
  }
  const places: KnownLore[] = [...known.values()].map(({ place, scenes }) => ({
    id: `places:${place.key}`,
    category: "places",
    title: place.name,
    ...(place.group ? { group: place.group } : {}),
    ...(place.summary ? { summary: place.summary } : {}),
    body: [...(place.text ? [paragraph(place.text)] : []), { kind: "heading", text: "Scenes Here" }, { kind: "list", items: scenes.map((s) => [s]) }],
  }))
  const unfound = new Set(order.flatMap((e) => placeOf(content, e)?.key ?? []).filter((key) => !known.has(key)))
  const lockedPlaces: LockedLore[] = [...unfound].map((_, i) => ({ id: `places:locked:${i + 1}`, category: "places", locked: true }))

  // People, as the turns showed them, in the order the party met them. One entry a name.
  // When splitParty + viewerHeroId are active, exclude turns/NPCs from encounters this hero never visited.
  const ws = normalizeWorldState(progress.worldState)
  const scope = heroJournalScope(progress.splitParty, progress.viewerHeroId)
  const met = new Map<string, { id: string; c: SeenCharacter }>()
  const seenIds = new Set<string>()
  for (const t of [...progress.turns].sort((a, b) => a.order - b.order)) {
    if (scope.visitedEncounters && !scope.visitedEncounters.has(t.encounterId)) continue
    for (const c of t.characters) {
      if (c.type === "pc" || c.master) continue
      if (scope.hiddenNpcIds?.has(c.id)) continue
      seenIds.add(c.id)
      const prior = met.get(c.name)
      met.set(c.name, { id: prior?.id ?? c.id, c })
    }
  }
  const people: KnownLore[] = [...met.values()].map(({ id, c }) => {
    const role = [c.race, c.archetype].filter(Boolean).join(" ")
    const dead = ws.deadNpcs[id]
    const fellAt = dead && path.includes(dead.atEncounterId) ? encounters[dead.atEncounterId]?.title : undefined
    return {
      id: `people:${id}`,
      category: "people",
      title: c.name,
      ...(role ? { summary: role } : {}),
      body: [...(c.appearance?.trim() ? [paragraph(c.appearance.trim())] : []), ...(fellAt ? [paragraph(`Fell during “${fellAt}”.`)] : dead ? [paragraph("Fallen.")] : [])],
    }
  })
  const unmet = new Set<string>()
  for (const e of order)
    for (const ref of e.npcRefs) {
      if (seenIds.has(ref.id)) continue
      const name = entities.npcProfiles[ref.id]?.title ?? ref.id
      if (!met.has(name)) unmet.add(name)
    }
  const lockedPeople: LockedLore[] = [...unmet].map((_, i) => ({ id: `people:locked:${i + 1}`, category: "people", locked: true }))

  return [...(content.artifacts.lore ?? []), ...places, ...lockedPlaces, ...people, ...lockedPeople]
}

/** The journal's quests and lore together. */
export function journalOf(content: JournalContent, progress: JournalProgress): JournalData {
  return { quests: questJournal(content, progress), lore: loreBook(content, progress) }
}
