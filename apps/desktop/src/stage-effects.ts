import type { ActionBeat, RollBeat, StoryBeat } from "@d20/gm-core/story/beats"
import { spellVisualEffect } from "@d20/gm-core/story/spell-visual"
import type { StagedEffectEntry } from "./stage-choreographer"

// What labelled paragraphs do on stage: effects and objects, each played once when its paragraph is first read.
// An attack in a hero's reply waits for the roll that decides it, and plays after the roll as a hit or a miss, unless
// the roll's outcome shows the attack itself. After a roll in the same step, an effect misses when its actor failed
// the roll or its target made it. No one walks by a beat: where everyone stands is the engine's.
export function stageEffects(
  paragraphs: readonly { text: string; beats: StoryBeat[] }[],
  turn: { _id: string; characters: readonly { id: string; rollRequired?: unknown }[] } | undefined,
  sentenceOf: (text: string, phrase: string) => number,
  viewers?: ReadonlySet<string>
) {
  type Entry = Omit<StagedEffectEntry, "s">
  const out = new Map<number, (Entry & { s: number })[]>()
  const all = paragraphs.flatMap((p, i) => p.beats.map((beat) => ({ beat, at: i })))
  const same = (a: StoryBeat, b: StoryBeat) => a.by.step === b.by.step && a.by.character === b.by.character
  // At the sentence that tells it, in its own paragraph. One played after a roll plays as that paragraph opens.
  const add = (at: number, own: number, entry: Entry) => out.set(at, [...(out.get(at) ?? []), { ...entry, s: at === own ? sentenceOf(paragraphs[at].text, entry.beat.text) : 0 }])
  // A crit or a fumble on the actor's own roll shows in the blow.
  const outcomeOf = (roll: RollBeat) => (roll.success && roll.attack?.critical ? "crit" : !roll.success && roll.natural === 1 ? "fumble" : undefined)
  // Where a beat's effect plays, whether it misses, and what the actor's own roll made it with (a weapon or a
  // spell, which picks the figure's move): undefined when it does not play yet, or not at all.
  const effectAt = (beat: Extract<StoryBeat, { kind: "action" }>, at: number, i: number): (Pick<Entry, "miss" | "outcome" | "using"> & { at: number }) | undefined => {
    let j = i - 1
    while (j >= 0 && same(all[j].beat, beat) && all[j].beat.kind !== "roll") j--
    const before = j >= 0 && same(all[j].beat, beat) ? all[j].beat : undefined
    if (before?.kind === "roll")
      return before.character === beat.actor
        ? { at, miss: !before.success, outcome: outcomeOf(before), using: before.spell ?? before.check }
        : { at, miss: before.character === beat.target && before.success }
    if (beat.by.step !== "reply") return { at, miss: false }
    let k = i + 1
    while (k < all.length && same(all[k].beat, beat)) k++
    // In parallel exploration another hero's beats may come between a reply and its roll: the actor's own next roll
    // decides it, unless they reply again first.
    let found = false
    for (let n = k; n < all.length; n++) {
      const next = all[n].beat
      if (next.kind === "reply" && next.character === beat.actor) break
      if (next.kind === "roll" && next.character === beat.actor) {
        k = n
        found = true
        break
      }
    }
    // A roll the player has still to make decides it later.
    if (!found && turn?.characters.find((c) => c.id === beat.actor)?.rollRequired) return undefined
    const roll = all[k]?.beat
    if (roll?.kind === "roll" && roll.character === beat.actor) {
      // The outcome shows the attack itself.
      for (let m = k + 1; m < all.length && same(all[m].beat, roll); m++) {
        const o = all[m].beat
        if (o.kind === "action" && o.actor === beat.actor && o.effect) return undefined
      }
      return { at: all[k + 1]?.at ?? all[k].at, miss: !roll.success, outcome: outcomeOf(roll), using: roll.spell ?? roll.check }
    }
    // A roll the player has still to make decides it later.
    if (k >= all.length && turn?.characters.find((c) => c.id === beat.actor)?.rollRequired) return undefined
    return { at, miss: false }
  }
  // Prefer the resolved cast. Reuse a matching reply's key if it played before the result arrived.
  // A different hero can answer in between. A new reply or attack by this hero ends the match.
  const pending = new Map<string, number>()
  const replies = new Map<number, number>()
  const replaced = new Set<number>()
  for (const [i, { beat }] of all.entries()) {
    if (beat.kind === "reply" || (beat.kind === "roll" && beat.attack)) pending.delete(beat.character)
    if (beat.kind === "action" && beat.by.step === "reply" && beat.effect && !["arrow", "slash", "impact"].includes(beat.effect.kind)) pending.set(beat.actor, i)
    if (beat.kind !== "feature" || !spellVisualEffect(beat.spell)) continue
    const reply = pending.get(beat.character)
    if (reply === undefined || (beat.by.step !== "roll" && beat.by.step !== "reply")) continue
    pending.delete(beat.character)
    replies.set(i, reply)
    replaced.add(reply)
  }
  for (const [i, { beat, at }] of all.entries()) {
    const key = `${turn?._id}:${i}`
    if (beat.kind === "feature") {
      const effect = spellVisualEffect(beat.spell)
      if (!effect) continue
      // The caster alone sees a sensed object's echo at a hosted table.
      const place = effect.kind === "sense" && viewers && !viewers.has(beat.character) ? undefined : beat.place
      // Magic Missile records one damage roll per dart, in order. A split cast has no single target to frame.
      const darts = beat.spell === "magic-missile" ? beat.harm?.map((roll) => roll.target) ?? (beat.target ? [beat.target, beat.target, beat.target] : []) : undefined
      const action: ActionBeat = { kind: "action", by: beat.by, actor: beat.character, text: beat.text, target: beat.target ?? darts?.[0], effect }
      add(at, at, { key: `${turn?._id}:${replies.get(i) ?? i}:fx`, beat: action, place, spell: beat.spell, darts, effect: true, miss: false, using: beat.name })
      continue
    }
    if (beat.kind !== "action") continue
    if (beat.object) add(at, at, { key: `${key}:own`, beat, effect: false, miss: false })
    const fx = beat.effect && !replaced.has(i) ? effectAt(beat, at, i) : undefined
    if (fx) add(fx.at, at, { key: `${key}:fx`, beat, effect: true, miss: fx.miss, outcome: fx.outcome, using: fx.using })
  }
  return out
}
