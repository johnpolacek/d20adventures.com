import { z } from "zod"
import type { StoryBeat } from "./beats"
import { privateTo } from "./render"

// Encounter-scoped settled scene state: what is already done in the current scene so no prompt redoes a one-time act
// (drawing a weapon already drawn, giving a nod already given, repeating a threat, or narrating "the first blow falls"
// after blows already landed). Pure ES2021 with zero SRD/Next/Clerk/Convex imports so Convex bundles it cleanly.

export type SceneFact = { id: string; text: string }

export const MAX_SCENE_FACTS = 10

const idSchema = z.string().min(1).max(80)
export const sceneFactSchema = z.object({ id: idSchema, text: z.string().min(1).max(240) })

// What the round-end GM returns beside its beats (both full and quiet round-ends).
export const sceneFactsField = {
  sceneFacts: z
    .array(
      z.object({
        id: z.string().describe("a short id in lowercase words joined by hyphens, or the id of a listed scene fact whose state changed"),
        text: z.string().describe("one short present-tense line (under 140 chars): a publicly settled act, posture, signal, crowd state, or delivered threat"),
      })
    )
    .optional()
    .catch(undefined)
    .describe("publicly settled scene facts newly established or updated this round, or omit when unchanged"),
  clearSceneFacts: z
    .array(z.string())
    .optional()
    .catch(undefined)
    .describe("ids of listed scene facts that no longer hold (for example, a weapon put away or a standoff ended), or omit"),
}

export type SceneFactsOutput = z.infer<typeof sceneFactsField.sceneFacts>

function slugId(raw: string): string {
  const lower = raw.toLowerCase()
  let out = ""
  let dash = false
  for (let i = 0; i < lower.length && out.length < 60; i++) {
    const ch = lower[i]
    const alnum = (ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9")
    if (alnum) {
      if (dash && out.length > 0) out += "-"
      out += ch
      dash = false
    } else if (out.length > 0) {
      dash = true
    }
  }
  return out.endsWith("-") ? out.slice(0, -1) : out
}

function cleanText(raw: string): string {
  const words = raw
    .replaceAll("\r", " ")
    .replaceAll("\n", " ")
    .replaceAll("\t", " ")
    .split(" ")
    .filter(Boolean)
    .join(" ")
    .trim()
  return words.slice(0, 200)
}

/** Clean and normalize model-emitted scene facts. Drops blank entries and enforces id/text caps. */
export function cleanSceneFacts(output: SceneFactsOutput | undefined): SceneFact[] {
  if (!output?.length) return []
  const cleaned: SceneFact[] = []
  for (const item of output) {
    const text = cleanText(item.text ?? "")
    const id = slugId(item.id ?? "") || slugId(text)
    if (id && text) cleaned.push({ id, text })
  }
  return cleaned
}

/**
 * Merge settled scene facts by id: remove any id listed in `clearIds`, upsert each updated fact (moving it to the end
 * as newest), and keep at most `MAX_SCENE_FACTS`.
 */
export function mergeSceneFacts(
  existing: readonly SceneFact[] = [],
  updates: readonly SceneFact[] = [],
  clearIds: readonly string[] = []
): SceneFact[] {
  const cleared = new Set(clearIds.map((id) => slugId(id)).filter(Boolean))
  const out = existing.filter((f) => !cleared.has(slugId(f.id))).map((f) => ({ id: f.id, text: f.text }))
  for (const fact of updates) {
    const fid = slugId(fact.id)
    if (!fid) continue
    const idx = out.findIndex((f) => slugId(f.id) === fid)
    if (idx >= 0) out.splice(idx, 1)
    out.push({ id: fact.id, text: fact.text })
  }
  return out.slice(-MAX_SCENE_FACTS)
}

export type SceneTurnLike = {
  order?: number
  encounterId: string
  story: readonly StoryBeat[]
}

/**
 * Predicate matching encounters that share the same continuous physical set (same `locationId`, no rest in between).
 * Keeps narrative continuity, hand state, and recent dialogue across same-set beat transitions (e.g. a negotiation
 * interrupted by a disturbance on the same dock) while resetting on location changes or rests.
 */
export function sameSetPredicate(
  encounters: Readonly<Record<string, { locationId?: string; rest?: unknown }>> | undefined,
  currentEncounterId: string
): (encounterId: string) => boolean {
  const current = encounters?.[currentEncounterId]
  const locationId = current?.locationId
  if (!locationId || current?.rest) return (id) => id === currentEncounterId
  return (id) => {
    if (id === currentEncounterId) return true
    const other = encounters?.[id]
    return Boolean(other && !other.rest && other.locationId === locationId)
  }
}

/**
 * Consecutive turns in the current scene up to and including `current`, oldest first.
 * Defaults to matching `current.encounterId`; pass `sameScene` to span continuous same-set transitions.
 * A return visit after leaving starts fresh.
 */
export function sceneTurnsOf<T extends SceneTurnLike>(
  allTurns: readonly T[],
  current: T,
  sameScene?: (encounterId: string) => boolean
): T[] {
  const belongs = sameScene ?? ((id: string) => id === current.encounterId)
  const currentOrder = current.order ?? Number.MAX_SAFE_INTEGER
  const earlier = allTurns
    .filter((t) => (t.order ?? 0) < currentOrder)
    .sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
  const away = earlier.findIndex((t) => !belongs(t.encounterId))
  const kept = away === -1 ? earlier : earlier.slice(0, away)
  return [...kept.reverse(), current]
}

export type HandState = {
  weapon?: string
  object?: string
  stowed?: string
}

/**
 * Engine-derived weapons/objects in hand (or stowed) across the current encounter's turns, folded from `ActionBeat.ready`,
 * `ActionBeat.object`, and non-spell weapon attack rolls. When `viewer` is given, private beats invisible to `viewer`
 * are skipped so hidden actions never leak.
 */
export function encounterHands(sceneTurns: readonly { story: readonly StoryBeat[] }[], opts?: { viewer?: string }): Map<string, HandState> {
  const hands = new Map<string, HandState>()
  const viewer = opts?.viewer
  const visible = (beat: StoryBeat) => {
    if (!viewer) return true
    const only = privateTo(beat)
    return !only || only.includes(viewer)
  }
  const get = (id: string): HandState => {
    let state = hands.get(id)
    if (!state) {
      state = {}
      hands.set(id, state)
    }
    return state
  }
  for (const turn of sceneTurns) {
    for (const beat of turn.story) {
      if (!visible(beat)) continue
      if (beat.kind === "feature" && beat.stolenObject && beat.target) {
        // The thief pockets it. Other onlookers see no deliberate handoff.
        const owner = hands.get(beat.target)
        if (owner?.object === beat.stolenObject) delete owner.object
        if (owner?.stowed === beat.stolenObject) delete owner.stowed
      }
      if (beat.kind === "feature" && beat.drank && hands.get(beat.character)?.object === "potion") delete get(beat.character).object
      if (beat.kind === "action") {
        if (beat.ready === "away") {
          const state = get(beat.actor)
          const putAway = state.object ?? state.weapon
          if (putAway) state.stowed = putAway
          delete state.weapon
          delete state.object
        } else if (beat.ready) {
          const state = get(beat.actor)
          // Keep a more specific attack weapon name when a generic "blade" ready tag follows a sword/dagger roll.
          if (!(beat.ready === "blade" && state.weapon && state.weapon !== "bow")) {
            state.weapon = beat.ready
          }
          delete state.stowed
        }
        if (beat.object?.use && beat.object.kind === "potion" && hands.get(beat.actor)?.object === "potion") {
          delete get(beat.actor).object
        }
        if (beat.object && !beat.object.use) {
          const to = beat.object.to
          if (to && to !== beat.actor) {
            const giver = hands.get(beat.actor)
            if (giver && giver.object === beat.object.kind) delete giver.object
            const receiver = get(to)
            receiver.object = beat.object.kind
            delete receiver.stowed
          } else {
            const state = get(beat.actor)
            state.object = beat.object.kind
            delete state.stowed
          }
        }
      } else if (beat.kind === "roll" && beat.attack && !beat.spell) {
        const state = get(beat.character)
        state.weapon = beat.check
        delete state.stowed
      }
    }
  }
  return hands
}

/** 1-based scene round of the first attack roll that hit in `sceneTurns`, or undefined while none has. */
export function firstHitRoundOf(sceneTurns: readonly { story: readonly StoryBeat[] }[]): number | undefined {
  const idx = sceneTurns.findIndex((t) => t.story.some((b) => b.kind === "roll" && !!b.attack && b.success === true))
  return idx === -1 ? undefined : idx + 1
}

export type SceneCharacterLike = {
  id: string
  name: string
  type?: string
  dead?: true
  fled?: true
  yielded?: true
  hitPoints?: number
  healthPercent?: number
}

const isOut = (c: SceneCharacterLike) => c.dead === true || c.fled === true || c.hitPoints === 0 || c.healthPercent === 0

/**
 * Combined prompt block for all narrative steps (NPC turns, roll outcomes, AI hero turns, round-end):
 * engine-derived weapons/objects in hand, first-blow state, yielded NPCs, and round-end settled `sceneFacts`.
 * Distinct from the spatial "Where Everyone Stands:" block.
 */
export function sceneStateNote(args: {
  sceneTurns: readonly { story: readonly StoryBeat[] }[]
  characters: readonly SceneCharacterLike[]
  sceneFacts?: readonly SceneFact[]
  viewer?: string
  hiddenIds?: ReadonlySet<string>
  includeIds?: boolean
  // Omit at round-end where `roundNote` already prints its stronger `First Blow:` line.
  includeFirstHit?: boolean
}): string {
  const hands = encounterHands(args.sceneTurns, { viewer: args.viewer })
  const lines: string[] = []

  for (const c of args.characters) {
    if (isOut(c)) continue
    if (args.hiddenIds?.has(c.id)) continue
    if (c.yielded) {
      lines.push(`- ${c.name}: yielded and out of the fight.`)
      continue
    }
    const hand = hands.get(c.id)
    if (!hand) continue
    const parts: string[] = []
    if (hand.weapon) parts.push(`weapon in hand (${hand.weapon})`)
    if (hand.object) parts.push(`holding ${hand.object}`)
    if (!parts.length && hand.stowed) parts.push(`${hand.stowed} put away`)
    if (parts.length) lines.push(`- ${c.name}: ${parts.join(", ")}.`)
  }

  if (args.includeFirstHit !== false) {
    const firstHit = firstHitRoundOf(args.sceneTurns)
    if (firstHit !== undefined) {
      lines.push(`- Blows have already landed in this scene (since round ${firstHit}). Do not narrate "the first blow falls" again.`)
    }
  }

  for (const fact of args.sceneFacts ?? []) {
    lines.push(`- ${args.includeIds ? `[${fact.id}] ` : ""}${fact.text}`)
  }

  if (!lines.length) return ""
  return `SETTLED IN THIS SCENE (already done — do not redo or contradict):\n${lines.join("\n")}\nWhat is settled stays settled: a weapon already drawn is not drawn again, a stowed item stays put away until a beat takes it out, a signal already given is not given again, and a threat or demand already made is not repeated unchanged.`
}

/** Round-end prompt instructions for maintaining `sceneFacts` and `clearSceneFacts`. */
export function sceneFactsPromptNote(): string {
  return `In "sceneFacts", record any publicly visible, settled state newly established or changed this round that later rounds must remember so no one redoes it: a weapon drawn or stowed, a signal or nod given, a background group's posture (such as sellswords drawing steel), a brawl or escalation stage reached, or a threat/demand already delivered. One short present-tense line each (under 140 chars), with a short hyphenated id. Reuse a listed [id] from SETTLED IN THIS SCENE to update a changed fact, and list ids that no longer hold in "clearSceneFacts" (for example, a weapon sheathed, a standoff ended, or — when transitioning to a new encounter on the same set — any old facts about NPCs, boats, or disturbances that have departed or ended). Never record hidden characters' private positions or actions here. A fact keeps what has happened, never what a later beat wishes undone: an alarm raised, someone fled, or something seen stays so while it still bears on the scene, and is not cleared or rewritten because a bluff or a plea came after. Omit both fields when nothing changed.`
}
