import { hasText, type RollBeat, type StoryBeat, type StoryBy, type TextBeat } from "./beats"

// Names for the ids a story holds. An id the lookup lacks reads as itself, capitalised ("owlbear" is "Owlbear").
export type StoryNames = Record<string, string | undefined>
export const nameOf = (names: StoryNames, id: string) => names[id] ?? id.replace(/(^|[-_\s])(\w)/g, (_, gap: string, c: string) => `${gap ? " " : ""}${c.toUpperCase()}`)
export const storyNames = (characters: readonly { id: string; name: string }[]): StoryNames => Object.fromEntries(characters.map((c) => [c.id, c.name]))

const sameBy = (a: StoryBy, b: StoryBy) => a.step === b.step && a.character === b.character
const who = (beat: StoryBeat) => (beat.kind === "action" ? beat.actor : beat.kind === "line" ? beat.speaker : undefined)
const sameLineRecipients = (a: { to?: string; alsoTo?: readonly string[] }, b: { to?: string; alsoTo?: readonly string[] }) => {
  if (a.to !== b.to) return false
  const aAlso = a.alsoTo ?? []
  const bAlso = b.alsoTo ?? []
  if (aAlso.length !== bAlso.length) return false
  return aAlso.every((id) => bAlso.includes(id))
}

// An attack is rolled against Armor Class and hits or misses. Anything else is rolled against a DC.
const verdictOf = (r: RollBeat) => (r.attack ? (r.success ? (r.attack.critical ? "Critical Hit" : "Hit") : "Miss") : r.success ? "Success" : "Failure")
export const rollSentence = (r: RollBeat) =>
  `${r.name} · ${r.check}: ${r.natural}${r.modifier !== undefined ? ` ${r.modifier < 0 ? "-" : "+"} ${Math.abs(r.modifier)} = ${r.total}` : ""}, ${r.attack ? "AC" : "DC"} ${r.dc}. ${verdictOf(r)}.`

export interface StoryParagraph {
  beats: StoryBeat[]
  text: string
}

// The story as paragraphs to read: an action and what its actor then says read as one paragraph, as do one speaker's
// lines in a row to the same recipient(s). Lines addressed to different recipients stay separate so pivots remain
// legible. Narration, rolls and replies each stand alone. A move has no words: it closes the paragraph before it, so
// the stage walks the character as that paragraph is read, as the Owlbear does as it is told charging. One before any
// words closes the first paragraph. A paragraph never opens with a move.
export function storyParagraphs(story: readonly StoryBeat[]): StoryParagraph[] {
  const out: StoryBeat[][] = []
  let early: StoryBeat[] = []
  for (const beat of story) {
    const last = out[out.length - 1]
    if (!hasText(beat)) {
      if (last) last.push(beat)
      else early.push(beat)
      continue
    }
    const prev = last?.[last.length - 1]
    const recipientMatches =
      prev?.kind === "line" && beat.kind === "line"
        ? sameLineRecipients(prev, beat)
        : prev?.kind === "action" && beat.kind === "line"
          ? !prev.target || !beat.to || prev.target === beat.to
          : false
    const joins = beat.kind === "line" && prev && (prev.kind === "action" || prev.kind === "line") && who(prev) === beat.speaker && sameBy(prev.by, beat.by) && recipientMatches
    if (joins) last.push(beat)
    else out.push([beat, ...early])
    early = []
  }
  return out.map((beats) => ({ beats, text: paragraphText(beats.filter(hasText)) }))
}

// One speaker's lines in a row read as one quotation, not as quotes set side by side.
function paragraphText(beats: readonly TextBeat[]): string {
  let text = ""
  for (const [i, beat] of beats.entries()) {
    if (beat.kind === "line" && beats[i - 1]?.kind === "line") text = `${text.slice(0, -1)} ${beat.text}"`
    else text = text ? `${text} ${beatText(beat)}` : beatText(beat)
  }
  return text
}

function beatText(beat: TextBeat): string {
  if (beat.kind === "line") return `"${beat.text}"`
  if (beat.kind === "roll") return rollSentence(beat)
  return beat.text
}

// The story as a script for the GM's prompts: each step's beats together, every spoken line under its speaker's name,
// rolls and the player's own words in brackets. A move is left out: where everyone stands now, the prompt says apart.
export function storyText(story: readonly StoryBeat[], names: StoryNames = {}): string {
  const blocks: string[][] = []
  let by: StoryBy | undefined
  for (const beat of story.filter(hasText)) {
    if (!by || !sameBy(by, beat.by)) blocks.push([])
    by = beat.by
    blocks[blocks.length - 1].push(scriptLine(beat, names))
  }
  return blocks.map((b) => b.join("\n")).join("\n\n")
}

// Who sees or hears a beat besides the narrator: everyone present, or for a private one only its actor or speaker and
// whoever it is aimed at.
export const privateTo = (beat: StoryBeat): string[] | undefined =>
  beat.kind === "action" && beat.private ? [beat.actor, ...(beat.target ? [beat.target] : [])] : beat.kind === "line" && beat.private ? [beat.speaker, ...(beat.to ? [beat.to] : [])] : (beat.kind === "roll" || beat.kind === "feature") && (beat.theft || (beat.kind === "feature" && beat.sensed)) && beat.private ? [beat.character] : undefined
const privateNote = (beat: StoryBeat, names: StoryNames) => {
  const only = privateTo(beat)
  return only ? ` (private to ${only.map((id) => nameOf(names, id)).join(" and ")})` : ""
}

// The story as one character knows it, a hero or an NPC: without the private beats they are not part of, or a player's
// own words for another hero before the GM wrote them in.
export const characterStory = (story: readonly StoryBeat[], id: string): StoryBeat[] =>
  story.filter((beat) => (beat.kind === "reply" ? beat.character === id : (privateTo(beat)?.includes(id) ?? true)))

// One beat as a script line. `marked` notes who a private beat is private to.
export function scriptLine(beat: TextBeat, names: StoryNames, marked = true): string {
  const note = marked ? privateNote(beat, names) : ""
  switch (beat.kind) {
    case "line":
      return `${nameOf(names, beat.speaker)}${beat.to ? ` to ${nameOf(names, beat.to)}` : ""}${beat.delivery ? `, ${beat.delivery}` : ""}${note}: "${beat.text}"`
    case "action":
      return `${beat.text}${note}`
    case "roll": {
      // The engine's own record of what the roll did, so a later prompt tells no other harm.
      if (beat.attack) {
        const landed = beat.success ? `${beat.attack.critical ? "a Critical Hit" : "a hit"} for ${beat.attack.taken ?? 0} damage` : "a miss"
        return `[${beat.name} attacks ${nameOf(names, beat.attack.target)} with ${beat.check}: ${beat.total} against Armor Class ${beat.dc}, ${landed}]`
      }
      const did = [
        ...(beat.harm ?? []).map((harm) => `${nameOf(names, harm.target)} ${harm.kind === "healing" ? "regains" : "loses"} ${harm.restored ?? harm.amount} hit points`),
        ...(beat.conditions ?? []).map((change) => `${nameOf(names, change.target)} is ${change.ends ? "no longer " : ""}${change.condition}`),
      ]
      return `[${beat.name} rolls ${beat.check}: ${beat.total} against DC ${beat.dc}, ${beat.success ? "success" : "failure"}${did.length ? `. ${did.join(". ")}` : ""}]`
    }
    case "reply":
      return `[The player wrote for ${nameOf(names, beat.character)}: ${beat.text}]`
    case "feature": {
      // What it hurt or healed, in words, so a later prompt knows it without the dice.
      const did = (beat.harm ?? []).map((harm) => `${nameOf(names, harm.target)} ${harm.kind === "healing" ? "regains" : "loses"} ${harm.restored ?? harm.amount} hit points`)
      return `[${beat.text}${did.length ? ` ${did.join(". ")}.` : ""}]`
    }
    default:
      return beat.text
  }
}

// The beats one step wrote last: the most recent action, for prompts that answer it.
export function lastStep(story: readonly StoryBeat[]): StoryBeat[] {
  const last = story[story.length - 1]
  if (!last) return []
  let i = story.length - 1
  while (i > 0 && sameBy(story[i - 1].by, last.by)) i--
  return story.slice(i)
}
