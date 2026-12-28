import type { EffectKind, RollBeat, StoryBeat } from "@d20/gm-core/story/beats"
import { spellVisualEffect } from "@d20/gm-core/story/spell-visual"
import type { Moment, Outcome, Tone } from "@d20/stage/director"

// What each paragraph of a turn's story is, for the stage's director to shoot (packages/stage/src/director.ts): a
// blow and how it landed, a death, a line and how it was said, an entrance. Read from the beats, never the wording,
// except for how a line was delivered, which the GM writes as a word or two.

export interface MomentContext {
  // The cast member who plays a character, by the character's id.
  castOf: (id: string | undefined) => string | undefined
  // A figure the set stages who has no turn, by cast id: an intro may still introduce them.
  staged?: (id: string) => string | undefined
  // How tall a cast member is, and whether they are a beast: someone to be looked up at.
  big: (castId: string) => boolean
  // The cast members who fall in this paragraph, dead: the game took them out.
  killed: (paragraph: number) => string[]
  // Heroes the paragraph drops to the ground, dying.
  dropped: (paragraph: number) => string[]
  // Someone coming on in this paragraph, from where to where, and how fast, in metres a second.
  arriving: (paragraph: number) => { cast: string; from: readonly [number, number]; home: readonly [number, number]; speed?: number } | undefined
  // The effects the host plays in this paragraph, by cast id: an attack in a hero's reply plays after the roll that
  // decides it, so often a paragraph later than the words.
  effects: (paragraph: number) => { actor: string; target?: string; point?: [number, number]; spell?: string; kind: EffectKind; miss: boolean; outcome?: "crit" | "fumble" }[]
  // The heroes' cast members, for the view that opens an encounter.
  party: string[]
  // Whether a character is an NPC the player has not met in an earlier turn (`metIn`): the first time they act or speak,
  // the camera introduces them.
  newcomer?: (id: string) => boolean
  // Whether this player reads the paragraph. One they do not read introduces nobody to them.
  read?: (paragraph: number) => boolean
}

const HUSHED = /whisper|murmur|breath|hush|soft|quiet|low voice|barely|undertone/i
const LOUD = /shout|roar|bellow|scream|yell|bark|thunder|cry|howl|boom/i
const TENSE = /cold|threat|menac|snarl|hiss|growl|grim|warn|icy|venom|sneer|glare|dead|flat|grit|tight|seeth|ang|furi|sharp|danger|steel|hard|curt|bitter|accus/i

// How a line was said: the GM's delivery first, then the line itself. In a fight, a line is never calm.
export function toneOf(text: string, delivery: string | undefined, fighting: boolean): Tone {
  const d = delivery ?? ""
  if (HUSHED.test(d)) return "hushed"
  if (LOUD.test(d) || (text.match(/!/g)?.length ?? 0) >= 2 || /\b[A-Z]{4,}\b/.test(text)) return "loud"
  if (TENSE.test(d) || fighting) return "tense"
  return "calm"
}

const outcomeOf = (r: RollBeat): Outcome => (r.attack?.critical ? "crit" : r.natural === 1 && !r.success ? "fumble" : r.success ? "hit" : "miss")

const actorOf = (b: StoryBeat) => (b.kind === "action" ? b.actor : b.kind === "line" ? b.speaker : undefined)

// Everyone who acted, spoke or was introduced in these paragraphs, by character id: who a player has met.
export function metIn(paragraphs: readonly { beats: StoryBeat[] }[]): Set<string> {
  const met = new Set<string>()
  for (const b of paragraphs.flatMap((p) => p.beats)) {
    const id = actorOf(b)
    if (id) met.add(id)
    if ((b.kind === "narration" || b.kind === "action") && b.introduces) met.add(b.introduces)
  }
  return met
}

// The paragraph that opens an encounter, or -1: its first intro paragraph. A turn that opens a new encounter tells the
// end of the last one first.
export function openingParagraph(paragraphs: readonly { beats: StoryBeat[] }[]): number {
  return paragraphs.findIndex((p) => p.beats[0]?.by.step === "intro")
}

// Every paragraph's moment, or null where the paragraph says nothing the camera should answer: it stays where it is,
// or the host frames a place.
export function storyMoments(paragraphs: readonly { beats: StoryBeat[] }[], ctx: MomentContext): (Moment | null)[] {
  const opening = openingParagraph(paragraphs)
  const all = paragraphs.flatMap((p) => p.beats)
  const fighting = all.some((b) => (b.kind === "roll" && b.attack) || (b.kind === "action" && b.effect))
  // The roll that decided a beat: each roller's last one before it. In parallel exploration heroes' beats interleave,
  // so one hero's blow is never read with another hero's roll.
  const lastRollByActor = new Map<string, RollBeat>()
  // Someone is introduced once: a hero told of them early is not shown them again as they step forward.
  const introduced = new Set<string>()
  // Characters who have acted or spoken so far this turn, so are new no longer.
  const acted = new Set<string>()
  return paragraphs.map((p, i) => {
    const beats = p.beats
    const first = beats[0]
    const rollHere = first?.kind === "roll" ? first : undefined
    // One of the party's own rolls: theirs takes the light when it takes the gold.
    const ours = (who: string) => (ctx.party.includes(who) ? { ours: true } : {})
    const moment = ((): Moment | null => {
      const killed = ctx.killed(i)
      const act = beats.find((b) => b.kind === "action" && b.effect) ?? beats.find((b) => b.kind === "action")
      const actor = act?.kind === "action" ? ctx.castOf(act.actor) : undefined
      if (killed.length) return { kind: "kill", victim: killed[0], killer: actor }
      const dropped = ctx.dropped(i)
      if (dropped.length) return { kind: "down", victim: dropped[0] }
      const enters = ctx.arriving(i)
      if (enters) return { kind: "entrance", who: enters.cast, monster: ctx.big(enters.cast), from: enters.from, home: enters.home, speed: enters.speed }
      if (rollHere) {
        const who = ctx.castOf(rollHere.character)
        if (!who) return null
        if (rollHere.deathSave) return { kind: "deathSave", hero: who, success: rollHere.success, fate: rollHere.deathSave.fate }
        if (rollHere.theft && ctx.castOf(rollHere.theft.target)) return { kind: "theft", thief: who, mark: ctx.castOf(rollHere.theft.target)!, part: "try" }
        if (rollHere.attack) return { kind: "windup", actor: who, target: ctx.castOf(rollHere.attack.target), outcome: outcomeOf(rollHere), ...ours(who) }
        const healed = rollHere.harm?.find((h) => h.kind === "healing")
        if (healed) return { kind: "heal", actor: who, target: ctx.castOf(healed.target) }
        return { kind: "check", actor: who, success: rollHere.success, natural: rollHere.natural, ...ours(who) }
      }
      const fx = ctx.effects(i)[0]
      if (fx) {
        // The roll that decided it, when it was the actor's own: a crit or a fumble shows in the blow.
        const roll = lastRollByActor.get(fx.actor)
        const outcome: Outcome = fx.miss ? (roll?.natural === 1 ? "fumble" : "miss") : roll?.attack?.critical ? "crit" : "hit"
        const { actor, target, kind } = fx
        if (fx.spell) return { kind: "spell", actor, target, point: fx.point, outcome: fx.outcome ?? (fx.miss ? "miss" : "hit") }
        if (target && (kind === "slash" || kind === "impact" || kind === "arrow")) return { kind: "strike", actor, target, outcome, ranged: kind === "arrow" }
        if (target && (kind === "bolt" || kind === "beam")) return { kind: "spell", actor, target, outcome }
        return { kind: "spell", actor, target, area: true, outcome }
      }
      const presents = beats.find((b) => (b.kind === "narration" || b.kind === "action") && b.introduces)
      const read = ctx.read?.(i) ?? true
      // Whoever the author presents, else, out of a fight, an NPC who acts or speaks for the first time.
      const fresh = fighting ? undefined : beats.map(actorOf).find((id) => id && !acted.has(id) && ctx.newcomer?.(id))
      const presented = presents && "introduces" in presents ? presents.introduces : undefined
      const newcomer = presented ? (ctx.castOf(presented) ?? ctx.staged?.(presented)) : ctx.castOf(fresh)
      if (read && newcomer && !introduced.has(newcomer)) {
        introduced.add(newcomer)
        return { kind: "introduction", who: newcomer }
      }
      const line = beats.find((b) => b.kind === "line")
      if (line?.kind === "line") {
        const speaker = ctx.castOf(line.speaker)
        if (speaker) return { kind: "line", speaker, listener: ctx.castOf(line.to), tone: toneOf(line.text, line.delivery, fighting) }
      }
      if (first?.kind === "feature") {
        const who = ctx.castOf(first.character)
        if (!who) return null
        const other = ctx.castOf(first.target)
        if (first.theft && other) return "caught" in first.theft ? { kind: "theft", thief: other, mark: who, part: "caught" } : { kind: "theft", thief: who, mark: other, part: "lifted" }
        if (spellVisualEffect(first.spell)) return { kind: "spell", actor: who, target: ctx.castOf(first.target), outcome: "hit" }
        const healed = first.harm?.find((h) => h.kind === "healing")
        if (healed) return { kind: "heal", actor: who, target: ctx.castOf(healed.target) }
        const hurt = first.harm?.find((h) => h.kind === "damage")
        if (hurt) return { kind: "spell", actor: who, target: ctx.castOf(hurt.target), outcome: "hit" }
        return { kind: "action", actor: who, target: ctx.castOf(first.target) }
      }
      if (act?.kind === "action" && actor) return { kind: "action", actor, target: ctx.castOf(act.target) }
      // An encounter's opening words, before anyone does anything: the place, with the party in it.
      if (i === opening && ctx.party.length) return { kind: "establish", party: ctx.party }
      return null
    })()
    for (const b of beats) {
      const cast = b.kind === "roll" ? ctx.castOf(b.character) : undefined
      if (b.kind === "roll" && cast) lastRollByActor.set(cast, b)
    }
    // Someone who has only just walked on is still to be introduced, once they do something. A monster's entrance is its
    // introduction.
    if ((ctx.read?.(i) ?? true) && !(moment?.kind === "entrance" && !moment.monster))
      for (const b of beats) {
        const id = actorOf(b)
        if (id) acted.add(id)
      }
    return moment
  })
}
