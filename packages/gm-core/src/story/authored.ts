import { type AuthoredOutput, authoredOutputSchema } from "./beats"
import { findCharacter, type StoryScene } from "./clean"
import { nameOf, type StoryNames } from "./render"

// An authored passage, such as an encounter's intro, read as beats. A paragraph may open with labels in braces:
//
//   {actor: owlbear, from: treeLine, pace: hurry} The Owlbear crashes out of the undergrowth.
//   {speaker: wollandora, to: owlbear} That's enough, beast of the wood!
//   {place: stones} The ancient Standing Stones rise around Thalbern.
//   {actor: thalbern, posture: kneel, private: true} Thalbern kneels unseen in the thicket below the stern.
//   {hero: branka-stoneveil} A broad dwarf with copper braids stares up at the old sigil over the arch.
//   {speaker: lyra, to: thalbern, smile: true} You came back for us.
//   {actor: lyra, sound: splash} Lyra goes over the rail into the black water.
//   {actor: lyra, introduces: Reinhard} She barely knows her escorts. Reinhard, big and gruff, runs security.
//
// With `speaker` it is a line, with `actor` an action, and otherwise narration. A paragraph without braces is
// narration. `hero` is an actor who is one of the heroes: with a `scene`, the paragraph is left out when that hero is
// not in it, as when a party does not include them. cleanStory then checks the ids against the scene, as it does the
// GM's. An NPC is introduced by the camera, which closes in and circles them, the first time they act or speak, with
// nothing to write. `introduces` is for someone a paragraph presents who does neither in it, such as Reinhard in Lyra's
// thoughts, or a figure the set stages with no turn of their own. Give each person a paragraph of their own.
const LABELS = /^\{([^}]*)\}\s*/
const KEYS: Record<string, keyof AuthoredOutput[number]> = {
  actor: "who",
  speaker: "who",
  target: "to",
  to: "to",
  place: "place",
  from: "from",
  pace: "pace",
  effect: "effect",
  element: "element",
  object: "object",
  handobject: "handObject",
  ready: "ready",
  gesture: "gesture",
  posture: "posture",
  smile: "smile",
  sound: "sound",
  delivery: "delivery",
  private: "private",
  introduces: "introduces",
}

export function authoredStory(text: string, scene?: StoryScene, deadIds?: ReadonlySet<string>): AuthoredOutput {
  const raw = text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .flatMap((paragraph) => {
      const p = paragraph.replace(/\s*\n\s*/g, " ").trim()
      if (!p) return []
      const m = p.match(LABELS)
      if (!m) return [{ kind: "narration", text: p }]
      const labels: Record<string, string | boolean> = {}
      for (const pair of m[1].split(",")) {
        const [k, ...v] = pair.split(":")
        const key = k.trim().toLowerCase() === "hero" ? "who" : KEYS[k.trim().toLowerCase()]
        if (key === "private" || key === "handObject" || key === "smile") labels[key] = /^true$/i.test(v.join(":").trim())
        else if (key && v.length) labels[key] = v.join(":").trim()
      }
      if (scene && /\bhero\s*:/i.test(m[1]) && !findCharacter(scene, String(labels.who ?? ""))) return []
      if (deadIds?.size && [labels.who, labels.to, labels.introduces].some((id) => typeof id === "string" && deadIds.has(id))) return []
      const kind = /\bspeaker\s*:/i.test(m[1]) ? "line" : /\b(actor|hero)\s*:/i.test(m[1]) ? "action" : "narration"
      return [{ ...labels, kind, text: p.slice(m[0].length).trim() }]
    })
  return authoredOutputSchema.parse(raw)
}

// An authored intro with a paragraph for each created hero, by hero id, after its last hero paragraph, or at its end
// when it has none. Each is labelled as that hero's, so it drops out as the authored ones do when they are absent.
export function withArrivals(text: string, arrivals: Record<string, string> = {}): string {
  const added = Object.entries(arrivals).map(([id, paragraph]) => `{hero: ${id}} ${paragraph.replace(/\s+/g, " ").trim()}`)
  if (!added.length) return text
  const paragraphs = text.replace(/\r\n/g, "\n").split(/\n\s*\n/)
  const heroes = paragraphs.flatMap((p, i) => (/^\{[^}]*\bhero\s*:/i.test(p.trim()) ? [i] : []))
  paragraphs.splice(heroes.length ? heroes[heroes.length - 1] + 1 : paragraphs.length, 0, ...added)
  return paragraphs.join("\n\n")
}

// An authored passage as a script with its labels taken off, for prompts that read the text: a line under its
// speaker's name, as storyText writes the story. A private paragraph is marked with who it is private to. With
// `viewer`, the text as that character knows it: a private paragraph they are not in is left out. With `names`, a
// paragraph about a hero who is not among them is left out.
export function authoredText(text: string, names: StoryNames = {}, viewer?: string): string {
  const cast = { cast: Object.entries(names).map(([id, name]) => ({ id, name: name ?? id })) }
  const idOf = (who: string) => findCharacter(cast, who)?.id ?? who
  return authoredStory(text, cast.cast.length ? cast : undefined)
    .flatMap((b) => {
      const only = b.private && b.kind !== "narration" ? [b.who, b.to].filter((w): w is string => Boolean(w)).map(idOf) : undefined
      if (only && viewer !== undefined && !only.includes(viewer)) return []
      const said = b.kind === "line" && b.who ? `${nameOf(names, idOf(b.who))}: "${b.text.replace(/^["“”]+|["“”]+$/g, "")}"` : b.text
      return [only?.length && viewer === undefined ? `${said} (private to ${only.map((id) => nameOf(names, id)).join(" and ")})` : said]
    })
    .join("\n\n")
}
