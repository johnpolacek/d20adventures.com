import { z } from "zod"
import { EFFECT_KINDS, ELEMENTS, GESTURES, OBJECT_KINDS, POSTURES, SOUNDS } from "./beats"
import type { StoryScene } from "./clean"

const EFFECTS: Record<(typeof EFFECT_KINDS)[number], string> = {
  arrow: "an arrow, bolt or thrown blade in flight",
  bolt: "a spell flung at someone",
  beam: "a ray from caster to target",
  burst: "a blast or wave where it lands",
  aura: "a glow around someone, a ward or a blessing",
  sparkles: "motes of healing or a charm",
  slash: "a blade, claw or bite striking",
  impact: "a heavy blow, a slam or a fall",
  sense: "a divination wave that senses magic",
  inspect: "runes focusing on an object to appraise it",
  mist: "fog, smoke or a vanishing",
}

// How a step writes its story, for every prompt that asks the GM for beats: the kinds, the rules, and the menus of
// ids it may use. The scene's places are offered only when it has a 3D set.
// The pronoun a sheet's gender gives, so the story never turns a woman into "he" halfway through a scene.
const pronoun = (gender?: string) => (!gender ? undefined : /^f|^wom/i.test(gender) ? "she" : /^m/i.test(gender) ? "he" : /non|they|^n/i.test(gender) ? "they" : undefined)

/**
 * Where a hero's words leave them, asked beside their beats in a judged scene, so the game walks them there or tells
 * where their feet ran out (../sheet/short-walk `walkTold`).
 */
export const ENDS_RULE = `
- Beside "beats", give "ends": the id, from Places, of where the hero stands once all of these words are done, as if nothing stopped them. It is never a place they only pass on the way: "up the ladder and into the loft" ends in the loft, not at the ladder. Give it even when it may be too far to reach, since the game says how far they get. Leave it out when they stay where they are, when a place is only looked at, spoken of or aimed at, and when someone stands in their way and may stop them.`
export const endsField = { ends: z.string().optional().catch(undefined).describe("The id of the place where the hero stands once all of the words are done, past any place on the way. Leave it out when they go nowhere") }

export function storyRules(scene: StoryScene): string {
  const cast = scene.cast
    .map((c) => {
      const notes = [pronoun(c.gender), c.type === "pc" ? "a player's hero" : undefined, c.silent ? "silent, no lines" : undefined, c.apart ? "away from everyone else, so each beat of theirs is private" : undefined].filter(Boolean)
      return `${c.id}: ${c.name}${notes.length ? ` (${notes.join(", ")})` : ""}`
    })
    .join("; ")
  const places = scene.places?.length ? scene.places.map((p) => `${p.id}: ${p.label}`).join("; ") : ""
  // The full name is said once, where the adventure opens. After that a named person goes by their first name, or by a
  // title with it: Sister Danica stays Sister Danica. Never shorten a beast or role title (like Giant Wolf Spider or Cowled Rogue) to its first word.
  const first = (name: string) => {
    const words = name.trim().split(/\s+/)
    return (/^(Sister|Brother|Father|Mother|Captain|Lord|Lady|Sir|Master|Elder|Old)$/.test(words[0]) ? words.slice(0, 2) : words.slice(0, 1)).join(" ")
  }
  const ROLE_PREFIX = new Set([
    "a",
    "an",
    "the",
    "giant",
    "dire",
    "scarred",
    "timber",
    "forest",
    "cowled",
    "hooded",
    "masked",
    "warehouse",
    "city",
    "blackthorn",
    "house",
    "mansion",
    "street",
    "market",
    "watch",
    "dock",
  ])
  const creatureOrRole = (name: string) => ROLE_PREFIX.has(name.trim().split(" ")[0]?.toLowerCase() ?? "")
  const people = scene.cast.filter((c) => c.type === "pc" || !creatureOrRole(c.name))
  const named = people.find((c) => c.type === "pc" && first(c.name) !== c.name.trim()) ?? people.find((c) => first(c.name) !== c.name.trim())
  const shared = people.filter((c) => people.some((o) => o.id !== c.id && first(o.name) === first(c.name)))
  const calling = `Call a named person by their first name${named ? `, as ${first(named.name)}, not ${named.name.trim()}` : ""}. Never their full name${shared.length ? `, except to tell apart ${shared.map((c) => c.name).join(" and ")}, who share one` : ""}. Keep beast and unnamed role titles intact (such as the giant wolf spider, the dire wolf, or the hooded archer) — never shorten a monster or role to its first word like "Giant" or "Cowled".`
  return `Write the story as "beats", a list in the order things happen:
Use only IDs from Characters for "who", "to" and "alsoTo". When acting on an object or a location, describe it in the text and omit "to" and "alsoTo". ${places ? 'Use only IDs from Places for "place" and "from".' : 'Omit "place" and "from" throughout.'}
- narration: the scene or an outcome, in the narrator's voice.${places ? ' "place": the id of a place it shows.' : ""}
- action: one character doing something. "who": their id. "to": the id of whoever it is aimed at (including another hero when looking at, nodding to, or addressing them), and "alsoTo": ids of any other characters also aimed at.${places ? ' "from": the id of the place they come from, only when they enter the scene. "pace": how they move when they come in or move about the scene: walk, hurry for a run, sprint for running all out, or sneak. Give it only on an action that covers ground, as sprint for one who sprints away; leave it out when they hold still, crouch in place or stay where they are.' : ""} "effect" and "element": what an attack or spell looks like, if anything visible happens. "object": a portable item the actor actually holds in hand, shows, uses, or hands over. Leave it out for stationary props on a table, desk, or altar that they merely touch, point at, or lean over (such as a gate ledger on a table), and leave it out when closing or putting an item away (use "ready": "away" instead). Set "useObject" to true when the actor uses it themselves, such as drinking a potion, reading a book or scroll, picking a lock or playing a lute. Set "handObject" to true (with "to") only when the actor actually hands or passes that object to "to", never just because they face, bow to, or speak to someone while holding something. This only shows an action already happening in the story. "ready": a weapon they take in hand and keep ready, as an arrow nocked or a sword drawn: bow or blade, or away when they sheathe or sling it or put away something they hold (as a scrollcase tucked into a coat). Leave it out for an attack, which shows its own weapon.
- On actions and lines, use optional "gesture" and "posture" only for visible body language already happening in that beat. A nod to someone takes "gesture": "nod" and their id in "to". Examining tracks on one knee takes "posture": "kneel" and "gesture": "examine". Leave both out for ordinary speech, attacks and things merely discussed. Set "smile" to true on a friendly action or line whose actor or speaker smiles, as in a warm welcome, thanks or a joke. Leave it out when they are only polite, wary, grim or hostile. Never invent a hero's reaction.
- "sound", on a narration or action: only when its text says one of these happens: a door opens, closes or creaks, a chest's lid opens, someone goes into water, wood is split or prised open, a rope is cut, or a monster shrieks, screeches or squawks. For that cry always use an action with "who" set to the creature and "sound": "shriek" on the sentence where it cries out. Attacks and injuries already have their own sounds.
- line: words one character says aloud. "text" holds only the spoken words, with no quote marks. "who": the speaker. "to": whom they speak to (always set when addressing another hero or NPC), and "alsoTo": ids of any other characters also spoken to. "delivery": how, in a word or two.
An action or line that no one else present could see or hear, such as someone hidden acting unseen, a note slipped across, or an explicit whisper meant to be kept from others out of earshot, has "private": true. Only its actor or speaker and whoever it is aimed at know of it. On a "private": true action where an unseen or hidden character merely watches or spies on someone without being noticed, OMIT "to" so the watched character is not alerted (use "to" with "private": true only when the recipient actually shares the private interaction, like a whisper or passed note). Leave "private" out for anything said or done in the open, including people speaking quietly or low while standing together in the same huddle.
Narration and action text never hold a listed character's words: every word a listed character says goes in a line. Someone not in the list, such as a guest in a crowd, has no lines: their words go in quote marks in the narration that shows them speaking. Words someone reads from a book, letter, sign or inscription are written, not spoken: they go in quote marks in a narration, never in a line for whoever reads them. A beat is one or two sentences. Keep each spoken line brief, at most 2 short sentences (around 25 words), so it reads cleanly on screen.
${calling}
Magic items come only from the game: the story never has anyone find, buy, craft or be given a magic item the game has not given, and never says an item does more than the game has told.
Characters, by id: ${cast}.${places ? `\nPlaces, by id: ${places}.` : ""}
Effects: ${EFFECT_KINDS.map((k) => `${k} (${EFFECTS[k]})`).join(", ")}.
Elements: ${ELEMENTS.join(", ")}, or none for a weapon.
Objects: ${OBJECT_KINDS.join(", ")}.
Gestures: ${GESTURES.join(", ")}.
Postures: ${POSTURES.join(", ")}.
Sounds: ${SOUNDS.join(", ")}.
Use only these ids and words. Leave a field out rather than invent one.`
}
