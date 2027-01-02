import { sanitizeUserVisibleProse } from "../utils/narrative-utils"
import type { ActionBeat, AuthoredOutput, LineBeat, StoryBeat, StoryBy } from "./beats"

// Who and where a step may name: the characters in the scene, and the set's named places when it has a 3D scene.
export interface StoryCast {
  id: string
  name: string
  type?: string
  gender?: string
  // Dead or down: words given to them go to the narration without their name. A round end gave a guest's gasp to murdered Thaddeus.
  down?: boolean
  // Marked silent by the encounter: never speaks aloud. Any spoken line beat given to them is dropped.
  silent?: boolean
  // AI-controlled party member: allowed to speak in unprompted party banter while human PCs are strictly never spoken for.
  ai?: boolean
  // Away from everyone else, as a stowaway on a boat that has left (../sheet/stowaways): what they do is private.
  apart?: boolean
}
export interface StoryPlace {
  id: string
  label: string
}
export interface StoryScene {
  cast: readonly StoryCast[]
  places?: readonly StoryPlace[]
  // Everyone the set stages, for an authored intro. It may introduce a figure who stands there with no turn of their own,
  // such as the spearman at the stern in The Shipment. They cannot act or speak.
  staged?: readonly { id: string; name?: string }[]
}

const QUOTE = /["“”]([^"“”]+)["“”]/g
// A few quoted words inside a sentence: small first letter, no stop at the end. They are words heard, read or taken up,
// not said: "Cassia catches and on the scholar's lips" was a roll's outcome with its words taken out, and Barok, whose
// "face darkens at the word" cloth, said "cloth". Initials and mid-clause quoted titles/names (writes "Garlan's Strays"
// and an eight-mark debt) stay inline as marks rather than becoming spoken dialogue.
const MENTIONED = /(?<=[\w"”],?\s)["“](?:[a-z][^.!?,"“”]*|(?:[A-Z]\.\s?)+|[^.!?,"“”]+(?=["”]\s+[a-z]))["”]/g
const SAID_ONLY = /^["“][^"“”]+["”]$/
// What is left of a sentence once its quote is taken out, when it only said who spoke ("she says.", ", Wollandora
// replies,").
const TAG_ONLY =
  /^[\s,.:]*(?:(?:he|she|they|it|[A-Z][\w'-]*(?:\s[A-Z][\w'-]*)?)\s+)?(?:says|said|asks|asked|replies|replied|whispers|murmurs|growls|calls|shouts|adds|answers|mutters|snaps|warns|continues)(?:\s+(?:softly|quietly|firmly|gently|again|coldly|calmly))?[\s,.:]*$/i

const lower = (s: string) => s.trim().toLowerCase()

// What a beat says once its quotes are taken out, without the bare speech tags they leave behind.
const unspoken = (text: string) =>
  text
    .replace(QUOTE, " ")
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.trim() && !TAG_ONLY.test(s))
    .join(" ")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim()

export function findCharacter(scene: StoryScene, value: string | undefined): StoryCast | undefined {
  if (!value?.trim()) return undefined
  const v = lower(value)
  return (
    scene.cast.find((c) => lower(c.id) === v) ??
    scene.cast.find((c) => lower(c.name) === v) ??
    scene.cast.find((c) => lower(c.name).split(/\s+/)[0] === v.split(/\s+/)[0] && v.split(/\s+/)[0].length > 2)
  )
}

// A staged figure by id or full name.
function findStaged(scene: StoryScene, value: string | undefined) {
  if (!value?.trim()) return undefined
  const v = lower(value)
  return scene.staged?.find((c) => lower(c.id) === v || (c.name && lower(c.name) === v))
}

export function findPlace(scene: StoryScene, value: string | undefined): StoryPlace | undefined {
  if (!value?.trim() || !scene.places) return undefined
  const v = lower(value)
  return scene.places.find((p) => lower(p.id) === v) ?? scene.places.find((p) => lower(p.label) === v)
}

const isHero = (c: StoryCast | undefined) => c?.type === "pc"
// A human hero speaks only in their own reply. Any other step that gives a human hero words is writing for the player.
// AI-controlled party members and non-PC companions may also speak during unprompted party banter.
const maySpeak = (speaker: StoryCast, by: StoryBy) =>
  !speaker.down &&
  !speaker.silent &&
  (!isHero(speaker) || (by.step === "reply" && by.character === speaker.id) || (by.step === "banter" && Boolean(speaker.ai)))

// Spoken words without their quote marks. A line cut from before its speech tag ("We have a problem," she says) ends
// on a full stop.
const unquote = (text: string) =>
  paired(
    text
      .trim()
      .replace(/^["“”']+|["“”']+$/g, "")
      .trim()
      .replace(/,$/, ".")
  )

// A line that opens or ends on words quoted from someone else gets back the mark that went with the line's own:
// “Privately,” says the one in spectacles.
const paired = (words: string) => {
  const letters = [...words]
  const marks = letters.flatMap((letter, i) => ('"“”'.includes(letter) ? [i] : []))
  if (marks.length % 2 === 0) return words
  const first = marks[0]
  const mark = letters[first]
  const closes = mark === "”" || (mark === '"' && first > 0 && letters[first - 1].trim() !== "")
  return closes ? `${mark === "”" ? "“" : mark}${words}` : `${words}${mark === "“" ? "”" : mark}`
}

export interface StoryCleanStats {
  /** Spoken lines attributed to a living PC outside that hero's own reply step, dropped by `maySpeak`. */
  pcLineHijacks: number
  /** Invalid or disallowed stage references dropped during cleaning (unknown who/to/place/from, silent/down speaker). */
  stageDrops: number
  /** Exact dropped field and rejected value for each stage drop (present only when `stageDrops > 0`). */
  drops?: string[]
}

// The beats a step wrote, checked against the scene: ids resolved from names, anything off a menu dropped, spoken words
// kept out of narration and actions, and every text cleaned as prose shown to players. Returns both the cleaned beats
// and deterministic drop statistics without side effects.
export function cleanStoryWithStats(output: AuthoredOutput, scene: StoryScene, by: StoryBy): { beats: StoryBeat[]; stats: StoryCleanStats } {
  const beats: StoryBeat[] = []
  const drops: string[] = []
  const stats: StoryCleanStats = { pcLineHijacks: 0, stageDrops: 0 }
  const drop = (reason: string) => {
    stats.stageDrops++
    drops.push(reason)
  }
  const line = (speaker: StoryCast, text: string, to?: StoryCast, alsoTo?: string[], delivery?: string, hidden?: boolean, cue?: AuthoredOutput[number]) => {
    const words = unquote(sanitizeUserVisibleProse(text))
    if (!words) return
    if (!maySpeak(speaker, by)) {
      if (isHero(speaker) && !speaker.down && !speaker.silent) stats.pcLineHijacks++
      else drop(`${speaker.silent ? "silent" : speaker.down ? "down" : "disallowed"} speaker "${speaker.id}"`)
      return
    }
    const beat: LineBeat = { kind: "line", by, text: words, speaker: speaker.id }
    if (to && to.id !== speaker.id) beat.to = to.id
    const extras = alsoTo?.filter((cid) => cid !== speaker.id && cid !== beat.to)
    if (extras?.length) beat.alsoTo = extras
    const how = delivery?.trim().replace(/[.,]+$/, "")
    if (how && how.length <= 40) beat.delivery = how
    if (cue?.gesture) beat.gesture = cue.gesture
    if (cue?.posture) beat.posture = cue.posture
    if (cue?.smile) beat.smile = true
    if (hidden || speaker.apart) beat.private = true
    beats.push(beat)
  }
  // Words of someone with no turn, such as a guest in the crowd, join the narration before them, which shows who
  // speaks. On their own they read as a quote from no one.
  const said = (text: string) => {
    const last = beats[beats.length - 1]
    if (last?.kind === "narration") last.text = `${last.text} ${text}`
    else beats.push({ kind: "narration", by, text })
  }
  let broken = false
  for (const out of output) {
    // One beat reads as one paragraph: a line break inside it would split it in the text views.
    const text = sanitizeUserVisibleProse((out.text ?? "").replace(/\s*\n\s*/g, " ")).trim()
    if (!text) continue
    const who = findCharacter(scene, out.who)
    const to = findCharacter(scene, out.to)
    if (out.who?.trim() && !who) drop(`unknown who "${out.who.trim()}"`)
    if (out.to?.trim() && !to) drop(`unknown to "${out.to.trim()}"`)
    const introduces = (findCharacter(scene, out.introduces) ?? findStaged(scene, out.introduces))?.id
    if (out.introduces?.trim() && !introduces) drop(`unknown introduces "${out.introduces.trim()}"`)
    const alsoTo: string[] = []
    for (const raw of out.alsoTo ?? []) {
      const resolved = findCharacter(scene, raw)
      if (!resolved) {
        if (raw.trim()) drop(`unknown alsoTo "${raw.trim()}"`)
        continue
      }
      if (resolved.id !== who?.id && resolved.id !== to?.id && !alsoTo.includes(resolved.id)) alsoTo.push(resolved.id)
    }
    if (out.kind === "line") {
      if (who?.silent) {
        drop(`silent speaker "${who.id}"`)
        continue
      }
      // One sentence written as two lines: the first ended on a comma, and the same speaker goes on in lower case.
      const last = beats[beats.length - 1]
      const more = unquote(text)
      if (broken && last?.kind === "line" && last.speaker === who?.id && more[0] !== more[0]?.toUpperCase()) {
        last.text = `${last.text.slice(0, -1)}, ${more}`
        broken = text.endsWith(",")
        continue
      }
      broken = text.endsWith(",")
      if (who && !who.down) line(who, text, to, alsoTo, out.delivery, out.private, out)
      else {
        if (who?.down) drop(`down speaker "${who.id}"`)
        said(`"${unquote(text)}"`)
      }
      continue
    }
    if (out.kind === "action" && who) {
      // Spoken words in an action are the actor's, split out as their lines after what they do.
      const mentions: string[] = []
      const own = text.replace(MENTIONED, (words) => `\u0001${mentions.push(words) - 1}\u0002`)
      const spoken = [...own.matchAll(QUOTE)].map((m) => m[1])
      const rest = unspoken(own).replace(/\u0001(\d+)\u0002/g, (_, n) => mentions[Number(n)])
      const action: ActionBeat = { kind: "action", by, text: rest, actor: who.id }
      if (to && to.id !== who.id) action.target = to.id
      if (alsoTo.length) action.alsoTo = alsoTo
      if (introduces) action.introduces = introduces
      // Where they come in from, when they enter. Where they end up is the engine's: the story does not move anyone.
      const from = findPlace(scene, out.from)?.id
      if (out.from?.trim() && !from) drop(`unknown from "${out.from.trim()}"`)
      if (from) action.enters = { from, ...(out.pace ? { pace: out.pace } : {}) }
      // How they move within the scene, when they do: the engine moves them, and this is how the stage plays it.
      else if (out.pace) action.pace = out.pace
      if (out.effect) action.effect = { kind: out.effect, ...(out.element ? { element: out.element } : {}) }
      if (out.gesture) action.gesture = out.gesture
      if (out.posture) action.posture = out.posture
      if (out.smile) action.smile = true
      if (out.ready) action.ready = out.ready
      if (out.object && (out.ready !== "away" || out.handObject)) {
        action.object = { kind: out.object, ...(out.useObject ? { use: true } : out.handObject && action.target ? { to: action.target } : {}) }
      }
      if (out.sound) action.sound = out.sound
      if (out.private || who.apart) action.private = true
      if (rest && /\w/.test(rest)) beats.push(action)
      for (const words of spoken) line(who, words, to, alsoTo, undefined, out.private)
      continue
    }
    if (out.kind === "action" && !out.who?.trim()) drop("action missing who")
    const place = findPlace(scene, out.place)?.id
    if (out.place?.trim() && !place) drop(`unknown place "${out.place.trim()}"`)
    if (!place && SAID_ONLY.test(text)) {
      said(text)
      continue
    }
    // Quoted words in a narration stay in it. They were once given to the one character the narration named, and
    // "Kara hears the guard shout \"Halt!\"" put the guard's word in Kara's mouth. A speaker is the line beat's to say.
    if (/\w/.test(text)) beats.push({ kind: "narration", by, text, ...(place ? { place } : {}), ...(introduces ? { introduces } : {}), ...(out.sound ? { sound: out.sound } : {}) })
  }
  // What is told on the turn of one away from the others happens where only they are.
  const alone = beats.length ? scene.cast.find((c) => c.apart && c.id === by.character) : undefined
  const told = alone ? beats.map((beat): StoryBeat => (beat.kind === "narration" ? { kind: "action", by, text: beat.text, actor: alone.id, private: true, ...(beat.sound ? { sound: beat.sound } : {}) } : beat)) : beats
  return { beats: told, stats: drops.length ? { ...stats, drops } : stats }
}

export function cleanStory(output: AuthoredOutput, scene: StoryScene, by: StoryBy): StoryBeat[] {
  return cleanStoryWithStats(output, scene, by).beats
}

export function cleanStoryMetered(
  output: AuthoredOutput,
  scene: StoryScene,
  by: StoryBy,
  meter?: { storyClean?(stats: StoryCleanStats, by: StoryBy): void }
): StoryBeat[] {
  const { beats, stats } = cleanStoryWithStats(output, scene, by)
  meter?.storyClean?.(stats, by)
  return beats
}

// Lines a character has already said, word for word, taken out of new beats: a line said again is dropped, and one that
// begins with a line said before keeps only what follows it. Closing the first night at the Dragonbone, the round's
// end had Eamon make his whole offer again, though his notes have him say it once and the round's rules forbid it.
// Only the words are compared, never what they mean.
export function withoutSaidAgain(beats: StoryBeat[], earlier: readonly StoryBeat[]): StoryBeat[] {
  const plain = (text: string) => text.split(" ").filter(Boolean).join(" ").trim()
  const said = new Map<string, string[]>()
  for (const b of earlier) if (b.kind === "line") said.set(b.speaker, [...(said.get(b.speaker) ?? []), plain(b.text)])
  return beats.flatMap((b): StoryBeat[] => {
    if (b.kind !== "line") return [b]
    let text = plain(b.text)
    for (const before of said.get(b.speaker) ?? []) {
      if (!before) continue
      if (text === before) return []
      if (text.startsWith(`${before} `)) text = text.slice(before.length).trim()
    }
    return text === plain(b.text) ? [b] : text ? [{ ...b, text }] : []
  })
}
