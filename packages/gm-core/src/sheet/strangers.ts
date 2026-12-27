import { equipmentById } from "@d20/srd/equipment"
import type { StoryBeat } from "../story/beats"
import type { KnownFact } from "../story/knowledge"
import { namesHeard } from "../story/names"
import type { TurnCharacter } from "../types/adventure"
import { hasFled, isDown, isIncapacitated } from "../utils/turn-actors"
import { isHidden } from "./conditions"
import { found, hideTotal, passivePerception } from "./hiding"
import type { EncounterFloor } from "./placement"
import { canSee, type Lighting } from "./sight"
import { coverBetween, feetBetween, placedOf } from "./space"

/**
 * Heroes who have never met noticing one another, in an adventure whose heroes start as strangers (`strangers: true`).
 *
 * Heroes are allies by rule, so nothing in ./hiding has one notice another. In Covert Cargo Poppen and Thalbern each
 * crept under the same cabin windows, 5 feet apart, and neither was told. So, as a hero's turn ends:
 * - Two within 10 feet with a clear line of sight notice each other with no roll, however well either hides.
 * - Farther off, one who hid is noticed by a Passive Perception that meets their Stealth total.
 * - The Search action finds one who hid when its check meets that total (./hiding `searchRoll`).
 *
 * A notice is private to the one who notices. It gives no name, and the one noticed stays hidden from everyone else.
 */

/** How near two strangers notice each other with no roll, in feet. */
export const CLOSE_FEET = 10

type Told = { story?: readonly StoryBeat[] }

/** Who a hero has noticed so far, as the story's own beats keep it. */
export const spottedBy = (observer: string, turns: readonly Told[]): Set<string> =>
  new Set(turns.flatMap((turn) => (turn.story ?? []).flatMap((beat) => (beat.kind === "feature" && beat.sensed === "hider" && beat.character === observer && beat.target ? [beat.target] : []))))

const here = (character: TurnCharacter) => character.type === "pc" && !isDown(character) && !hasFled(character)

/** The heroes who hide now and whom this one has neither noticed nor met: who a Search of theirs may find. */
export function hiddenStrangers(observer: string, args: { characters: readonly TurnCharacter[]; turns: readonly Told[]; knowledge?: readonly KnownFact[] }): string[] {
  if (args.characters.find((character) => character.id === observer)?.type !== "pc") return []
  const spotted = spottedBy(observer, args.turns)
  const heard = namesHeard(args.knowledge, { characters: args.characters, story: args.turns.flatMap((turn) => turn.story ?? []) })
  return args.characters.filter((other) => other.id !== observer && here(other) && isHidden(other) && !spotted.has(other.id) && !heard(observer, other.id)).map((other) => other.id)
}

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a")

// A stranger as they look: "a human with a longbow".
function looks(character: TurnCharacter): string {
  const people = character.race?.trim().toLowerCase() || "stranger"
  const weapon = equipmentById.get(character.sheet?.weapons?.[0] ?? "")?.name.toLowerCase()
  return `${article(people)} ${people}${weapon ? ` with ${article(weapon)} ${weapon}` : ""}`
}

/** One hero noticing another, as an entry of the story only they read. */
export function spottedBeat(observer: TurnCharacter, other: TurnCharacter): StoryBeat {
  const feet = feetBetween(observer, other)
  return {
    kind: "feature",
    by: { step: "round", character: observer.id },
    character: observer.id,
    name: "Noticed",
    sensed: "hider",
    private: true,
    target: other.id,
    text: `${observer.name} notices ${looks(other)}${feet === undefined ? "" : `, ${Math.max(1, Math.round(feet))} feet away`}.`,
  }
}

/** Every notice strangers make of one another where they now stand, each told once in an adventure. */
export function strangersNoticed(args: {
  characters: readonly TurnCharacter[]
  /** Every turn of the adventure so far, the one in play among them. */
  turns: readonly Told[]
  knowledge?: readonly KnownFact[]
  floor?: EncounterFloor
  lighting?: Lighting
}): StoryBeat[] {
  const { characters, turns, floor, lighting } = args
  const story = turns.flatMap((turn) => turn.story ?? [])
  const heard = namesHeard(args.knowledge, { characters, story })
  // One who has spoken or acted in the open is no surprise to anyone, unless they hide now.
  const open = new Set(story.flatMap((beat) => (beat.kind === "action" && !beat.private ? [beat.actor] : beat.kind === "line" && !beat.private ? [beat.speaker] : [])))
  const heroes = characters.filter(here)
  return heroes.flatMap((observer) => {
    if (isIncapacitated(observer)) return []
    const spotted = spottedBy(observer.id, turns)
    return heroes.flatMap((other) => {
      if (other.id === observer.id || spotted.has(other.id) || heard(observer.id, other.id)) return []
      const hidden = isHidden(other)
      if (!hidden && open.has(other.id)) return []
      const from = placedOf(observer)
      const to = placedOf(other)
      const feet = feetBetween(observer, other)
      if (!from || !to || feet === undefined) return []
      const near = feet <= CLOSE_FEET + 1e-6
      if (!near && !(hidden && passivePerception(observer, characters, lighting, other) >= hideTotal(other))) return []
      // The Hide's own Invisible is what is being seen past. One a spell gave still holds.
      if (!canSee(observer, found(other), characters, lighting)) return []
      if (floor && coverBetween(floor.solids, from, to, [], "space", floor.levels) === "total") return []
      return [spottedBeat(observer, other)]
    })
  })
}
