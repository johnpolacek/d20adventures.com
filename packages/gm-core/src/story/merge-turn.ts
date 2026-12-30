// Pure, browser- and Convex-safe turn merge (ES2021, no SRD imports).
//
// In parallel exploration several heroes' beats commit to one turn at once. None of them may write the turn's whole
// story or cast, which would drop what another hero committed meanwhile. Each merges only what it changed: beats to
// append, the characters it touched, and the focus moment it started or pulled a hero into. Convex runs this in one
// transaction (convex/turns.ts), and the desktop's local store at once (apps/desktop/runtime/store.ts).

import type { EncounterMode } from "../sheet/encounter-mode"
import { type Focus, pullIn } from "../sheet/focus"
import { slotOf, type TurnSlotFlags, withSlot } from "../sheet/turn-slot"
import { type ActorLike, isDown, isIncapacitated, takesTurn } from "../utils/turn-actors"
import { sameValue } from "./gear-commit"

/** `was` is the character as the beat read it, left out for one the beat brought in. */
export type CharacterPatch<Character> = { id: string; character: Character; was?: Character }

export type TurnMerge<Beat, Character extends { id: string }, Reaction> = {
  appendStory?: readonly Beat[]
  // Each replaces the character of its id, or joins the cast when there is none. With `was`, only the fields the beat
  // changed are written, so what a player did to the character meanwhile is kept, and one who has left stays gone.
  patchCharacters?: readonly CharacterPatch<Character>[]
  // The NPC whose turn this is, read as still to take it. Taken since, by another run of the round, nothing is merged.
  actor?: string
  // One way only: a merge can start combat, never end it.
  mode?: EncounterMode
  // `set` starts a focus moment (null clears it), keeping who the one already going has pulled in. `pullIn` then adds
  // a hero to whichever focus the turn holds.
  focus?: { set?: Focus | null; pullIn?: string }
  reaction?: Reaction | null
  updatedAt?: number
}

export type MergeableTurn<Beat, Character extends { id: string }, Reaction> = {
  story: readonly Beat[]
  characters: readonly Character[]
  mode?: EncounterMode
  focus?: Focus
  reaction?: Reaction
}

/**
 * What changed from `was` to `next`, written over `now`. A sheet is merged field by field too, so a wound to a hero never
 * puts back the coins they moved. Where both changed the same field, `next` stands.
 */
function changesOnto<T extends object>(now: T, was: T, next: T): T {
  const [current, before, after] = [now, was, next] as Record<string, unknown>[]
  const out = { ...current }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (sameValue(before[key], after[key])) continue
    if (key === "sheet" && current.sheet && before.sheet && after.sheet) out.sheet = changesOnto(current.sheet, before.sheet, after.sheet)
    else if (after[key] === undefined) delete out[key]
    else out[key] = after[key]
  }
  return out as T
}

type InOrder = Omit<ActorLike, "conditions"> & TurnSlotFlags & { conditions?: readonly { id: string; turns?: number }[] }

/**
 * In a fight, one who could not act gives up their turn as the round begins (../sheet/death `atRoundStart`). Freed
 * before their place in the order comes, they have it after all: Hold Person on Branka, at 2, broke on the cultist's
 * turn, at 13. Their place is still to come while anyone ahead of them had yet to act as the merge began. A Prone that
 * was to last through the turn they gave up ends on it.
 */
function givenBack<Character extends { id: string }>(before: readonly Character[], after: readonly Character[]): Character[] {
  const order = [...(before as readonly (Character & InOrder)[])].sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
  return (after as readonly (Character & InOrder)[]).map((now) => {
    const place = order.findIndex((one) => one.id === now.id)
    const was = order[place]
    if (!was || !isIncapacitated(was) || isDown(was) || slotOf(was).phase !== "complete") return now
    if (isIncapacitated(now) || isDown(now) || slotOf(now).phase !== "complete") return now
    if (!order.slice(0, place).some((one) => slotOf(one).phase !== "complete" && takesTurn(one))) return now
    const conditions = now.conditions?.map((entry) => (entry.id === "prone" && entry.turns === 2 ? { ...entry, turns: 1 } : entry))
    return withSlot({ ...now, ...(conditions ? { conditions } : {}) }, { phase: "pending" })
  })
}

/** The fields a merge changes on `turn`, each present only when it changes. `undefined` focus or reaction clears it. */
export function mergeTurnFields<Beat, Character extends { id: string }, Reaction>(
  turn: MergeableTurn<Beat, Character, Reaction>,
  merge: TurnMerge<Beat, Character, Reaction>
): { story?: Beat[]; characters?: Character[]; mode?: EncounterMode; focus?: Focus | undefined; reaction?: Reaction | undefined; updatedAt?: number } {
  const out: ReturnType<typeof mergeTurnFields<Beat, Character, Reaction>> = {}
  const actor = merge.actor === undefined ? undefined : turn.characters.find((c) => c.id === merge.actor)
  if (actor && slotOf(actor as TurnSlotFlags).phase === "complete") return out
  if (merge.appendStory?.length) out.story = [...turn.story, ...merge.appendStory]
  if (merge.patchCharacters?.length) {
    const byId = new Map(merge.patchCharacters.map((p) => [p.id, p]))
    // One the beat brought in, such as a creature a spell summons, joins the cast.
    const present = new Set(turn.characters.map((c) => c.id))
    out.characters = [
      ...turn.characters.map((c) => {
        const patch = byId.get(c.id)
        return !patch ? c : patch.was ? changesOnto(c, patch.was, patch.character) : patch.character
      }),
      ...merge.patchCharacters.filter((p) => !present.has(p.id) && !p.was).map((p) => p.character),
    ]
    if (turn.mode === "combat") out.characters = givenBack(turn.characters, out.characters)
  }
  if (merge.mode === "combat" && turn.mode !== "combat") {
    out.mode = "combat"
    // Combat goes by initiative, highest first, as `enterCombat` orders the cast.
    const initiative = (c: Character) => (c as { initiative?: number }).initiative ?? 0
    out.characters = [...(out.characters ?? turn.characters)].sort((a, b) => initiative(b) - initiative(a))
  } else if (merge.mode === "exploration" && turn.mode === undefined) out.mode = "exploration"
  if (merge.focus) {
    let focus = turn.focus
    const set = merge.focus.set
    if (set === null) focus = undefined
    else if (set) focus = focus?.id === set.id ? { ...set, pulled: [...new Set([...focus.pulled, ...set.pulled])] } : set
    if (merge.focus.pullIn && focus) focus = pullIn(focus, merge.focus.pullIn)
    if (focus !== turn.focus) out.focus = focus
  }
  if (merge.reaction !== undefined) out.reaction = merge.reaction ?? undefined
  if (merge.updatedAt !== undefined) out.updatedAt = merge.updatedAt
  return out
}

/**
 * The characters a merge should patch: those in `after` that differ from `before`, the cast as the turn held it when it
 * was read. Compared by value, so a character rebuilt with the same fields is left alone and never overwrites another
 * hero's change to it.
 */
export function diffCharacters<Character extends { id: string }>(before: readonly Character[], after: readonly Character[]): CharacterPatch<Character>[] {
  const prior = new Map(before.map((c) => [c.id, c]))
  return after.flatMap((character) => {
    const was = prior.get(character.id)
    if (!was) return [{ id: character.id, character }]
    return JSON.stringify(was) === JSON.stringify(character) ? [] : [{ id: character.id, character, was }]
  })
}
