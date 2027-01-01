import { isHidden } from "../sheet/conditions"
import { hiddenFrom } from "../sheet/hiding"
import type { TurnCharacter } from "../types/adventure"
import { companyOf, hasFled, isDead } from "../utils/turn-actors"
import type { ActionBeat, LineBeat, StoryBeat } from "./beats"
import { characterStory, scriptLine, storyNames } from "./render"
import { sceneTurnsOf } from "./scene-state"

// What passed between the NPCs and the heroes here in scenes before this one, word for word, for a prompt that plays
// one of them. A prompt once left all of it out: asked about the page she had told Branka to keep, Astrid gave the
// order again as if new. It is read from the saved story, so it costs no model call and is never saved apart.

type Round = { order?: number; encounterId: string; title?: string; story: StoryBeat[]; characters: unknown[] }
type Passed = LineBeat | ActionBeat
type Past = {
  turns: readonly Round[]
  turn: Pick<Round, "order" | "encounterId">
  sameScene?: (encounterId: string) => boolean
  placeOf?: (encounterId: string) => string | undefined
}

// The most lines and deeds shown, over every meeting: under 2,000 tokens. Six returns in ten in the saved playtests fit.
const MOST = 48

/** The title of the place an encounter is set in, where the adventure names one. */
export const placesOf =
  (artifacts: { encounters: Readonly<Record<string, { locationId?: string }>>; entities?: { locations?: Readonly<Record<string, { title: string }>> } }) =>
  (encounterId: string): string | undefined =>
    artifacts.entities?.locations?.[artifacts.encounters[encounterId]?.locationId ?? ""]?.title

// Each meeting's share of the whole: one each in turn, the latest meeting first, until none has more to show. So every
// meeting keeps some, and what a short one leaves goes to the long ones.
function shares(sizes: readonly number[], most: number): number[] {
  const out = sizes.map(() => 0)
  let left = Math.min(
    most,
    sizes.reduce((sum, n) => sum + n, 0)
  )
  while (left > 0)
    for (let i = sizes.length - 1; i >= 0 && left > 0; i--)
      if (out[i] < sizes[i]) {
        out[i]++
        left--
      }
  return out
}

// The `n` of a meeting to keep: how it began and ended, then what was said to someone by name, then what was said to
// all, then what was done, the latest first. Astrid's welcome to the ball would crowd out what she told Branka.
function kept(beats: readonly Passed[], n: number): Set<Passed> {
  const latest = [...beats].reverse()
  const ranked = [latest[0], beats[0], ...latest.filter((b) => b.kind === "line" && b.to), ...latest.filter((b) => b.kind === "line"), ...latest]
  return new Set([...new Set(ranked)].slice(0, n))
}

/**
 * What `viewer` lived through with the others here before this scene, or nothing. `viewer` is an NPC or a hero, and is
 * shown no private beat it had no part in. `npcs` and `heroes` are who is here now: what passed between the two sides
 * is shown, and what an NPC said aloud to no one by name.
 */
export function replayNote(args: Past & { viewer: { id: string; name: string }; npcs: readonly string[]; heroes: readonly string[] }): string {
  const { turns, turn, viewer, placeOf } = args
  const npcs = new Set(args.npcs)
  const heroes = new Set(args.heroes)
  const now = new Set<Round>(sceneTurnsOf<Round>(turns, { ...turn, story: [], characters: [] }, args.sameScene))
  const before = turns.filter((t) => (t.order ?? 0) < (turn.order ?? Number.MAX_SAFE_INTEGER) && !now.has(t)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

  const meetings: { visit: number; place: string; beats: Passed[] }[] = []
  const words = new Map<Passed, string>()
  // A place left and come back to is another meeting.
  let here: string | undefined
  let visit = 0
  for (const round of before) {
    const there = round.characters as TurnCharacter[]
    const place = placeOf?.(round.encounterId) ?? round.title ?? round.encounterId
    if (place !== here) visit++
    here = place
    if (!there.some((c) => c.id === viewer.id)) continue
    const names = storyNames(there)
    const metHero = there.some((c) => heroes.has(c.id))
    // What a hidden hero did to someone stays as unseen as it was. What they said was heard.
    const unseen = new Set(there.filter((c) => c.id !== viewer.id && isHidden(c)).map((c) => c.id))
    const passed = characterStory(round.story, viewer.id).filter((b): b is Passed => {
      if (b.kind !== "line" && b.kind !== "action") return false
      const from = b.kind === "line" ? b.speaker : b.actor
      const to = [b.kind === "line" ? b.to : b.target, ...(b.alsoTo ?? [])].filter((id): id is string => !!id)
      if (b.kind === "action" && unseen.has(from)) return false
      if (npcs.has(from)) return to.some((id) => heroes.has(id)) || (b.kind === "line" && !to.length && metHero)
      return heroes.has(from) && to.some((id) => npcs.has(id))
    })
    if (!passed.length) continue
    for (const b of passed) words.set(b, scriptLine(b, names))
    const last = meetings[meetings.length - 1]
    if (last?.visit === visit) last.beats.push(...passed)
    else meetings.push({ visit, place, beats: passed })
  }
  if (!meetings.length) return ""

  const share = shares(
    meetings.map((m) => m.beats.length),
    MOST
  )
  const told = meetings.flatMap(({ place, beats }, i) => {
    if (!share[i]) return []
    const keep = kept(beats, share[i])
    // Three dots stand where some was left out, so that what is missing does not read as never said.
    const lines = beats.flatMap((b, at) => (keep.has(b) ? [words.get(b) ?? ""] : at > 0 && !keep.has(beats[at - 1]) ? [] : ["..."]))
    return [`${place}:\n${lines.join("\n")}`]
  })
  return `WHAT ${viewer.name.toUpperCase()} KNOWS of earlier scenes with those here, word for word, oldest first. Three dots mark what is left out. All of it is over, and none of it is happening now. ${viewer.name} brings it up only when someone else does, or when it bears on this moment:
${told.join("\n\n")}`
}

const present = (characters: readonly TurnCharacter[], type: "pc" | "npc") => characters.filter((c) => c.type === type && !isDead(c) && !hasFled(c))

/** What an NPC remembers of the heroes here, for its own turn and for a roll that talks to it. Not one who hides from it. */
export function npcReplay(npc: TurnCharacter, characters: readonly TurnCharacter[], past: Past): string {
  const unseen = new Set(hiddenFrom(npc, characters).map((c) => c.id))
  const heroes = present(characters, "pc").filter((c) => !isHidden(c) && !unseen.has(c.id))
  return replayNote({ ...past, viewer: npc, npcs: [npc.id], heroes: heroes.map((c) => c.id) })
}

/** What an AI hero remembers of the NPCs here: what they said to any of the company, in the hero's hearing. */
export function heroReplay(hero: TurnCharacter, characters: readonly TurnCharacter[], past: Past): string {
  const company = companyOf(hero, characters)
  const npcs = present(company, "npc").filter((c) => !isHidden(c))
  return replayNote({ ...past, viewer: hero, npcs: npcs.map((c) => c.id), heroes: present(company, "pc").map((c) => c.id) })
}
