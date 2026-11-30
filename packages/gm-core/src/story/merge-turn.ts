// Pure, browser- and Convex-safe turn merge (ES2021, no SRD imports).
//
// In parallel exploration several heroes' beats commit to one turn at once. None of them may write the turn's whole
// story or cast, which would drop what another hero committed meanwhile. Each merges only what it changed: beats to
// append, the characters it touched, and the focus moment it started or pulled a hero into. Convex runs this in one
// transaction (convex/turns.ts), and the desktop's local store at once (apps/desktop/runtime/store.ts).

import type { EncounterMode } from "../sheet/encounter-mode"
import { type Focus, pullIn } from "../sheet/focus"

export type TurnMerge<Beat, Character extends { id: string }, Reaction> = {
  appendStory?: readonly Beat[]
  // Each replaces the character of its id, or joins the cast when there is none.
  patchCharacters?: readonly { id: string; character: Character }[]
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

/** The fields a merge changes on `turn`, each present only when it changes. `undefined` focus or reaction clears it. */
export function mergeTurnFields<Beat, Character extends { id: string }, Reaction>(
  turn: MergeableTurn<Beat, Character, Reaction>,
  merge: TurnMerge<Beat, Character, Reaction>
): { story?: Beat[]; characters?: Character[]; mode?: EncounterMode; focus?: Focus | undefined; reaction?: Reaction | undefined; updatedAt?: number } {
  const out: ReturnType<typeof mergeTurnFields<Beat, Character, Reaction>> = {}
  if (merge.appendStory?.length) out.story = [...turn.story, ...merge.appendStory]
  if (merge.patchCharacters?.length) {
    const byId = new Map(merge.patchCharacters.map((p) => [p.id, p.character]))
    // One the beat brought in, such as a creature a spell summons, joins the cast.
    const present = new Set(turn.characters.map((c) => c.id))
    out.characters = [...turn.characters.map((c) => byId.get(c.id) ?? c), ...merge.patchCharacters.filter((p) => !present.has(p.id)).map((p) => p.character)]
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
 * The characters a merge should patch: those in `after` that differ from `before`. Compared by value, so a character
 * rebuilt with the same fields is left alone and never overwrites another hero's change to it.
 */
export function diffCharacters<Character extends { id: string }>(before: readonly Character[], after: readonly Character[]): { id: string; character: Character }[] {
  const prior = new Map(before.map((c) => [c.id, JSON.stringify(c)]))
  return after.filter((c) => prior.get(c.id) !== JSON.stringify(c)).map((c) => ({ id: c.id, character: c }))
}
