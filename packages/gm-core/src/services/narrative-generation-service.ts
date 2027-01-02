import type { GmPorts } from "../ports"
import { armedAttackOf } from "../sheet/attack"
import { isHidden } from "../sheet/conditions"
import { type Drift, driftWords, floorOf } from "../sheet/drift"
import { type ActiveHotspot, castHotspots, type ReplyTarget } from "../sheet/encounter-mode"
import { spotWords } from "../sheet/placement"
import { spellWords } from "../sheet/spells"
import type { StoryBeat, StoryOutput } from "../story/beats"
import { cleanStory, cleanStoryMetered } from "../story/clean"
import { ENDS_RULE, endsField, storyRules } from "../story/prompt"
import { heroIdentityTags } from "../story/identity-tags"
import { characterScript, sceneFor, storyOutputObject } from "../story/turn"
import type { TurnCharacter } from "../types/adventure"
import { isApart } from "../utils/turn-actors"

/** A player's reply as written: the hero's beats, and in a judged scene the place their words leave the hero at. */
export type WrittenReply = { beats: StoryBeat[]; ends?: string }

export function createNarrativeGenerationService(ports: GmPorts) {
  const generateObject = ports.llm.generateObject.bind(ports.llm)
  // A player's reply for their hero, written into the story as the hero's beats: what they do, and what they say word
  // for word. Nothing is added that the player did not give.
  async function writeReply(args: {
    character: TurnCharacter
    playerInput: string
    turn: { encounterId: string; story: StoryBeat[]; characters: TurnCharacter[]; hotspots?: readonly ActiveHotspot[]; drift?: Drift }
    target?: ReplyTarget
    unheard?: string
    // The encounter has a judge block, and the game goes by where everyone stands (../sheet/short-walk `walkTold`).
    judged?: boolean
  }): Promise<WrittenReply> {
    const { character, playerInput, target, unheard } = args
    const by = { step: "reply" as const, character: character.id }
    const scene = await sceneFor(ports, args.turn)
    const tags = heroIdentityTags(character)
    const armed = armedAttackOf(character)
    const info = [
      `Name: ${character.name} (id ${character.id})`,
      character.gender ? `Gender: ${character.gender}` : "",
      tags.species ? `Species: ${tags.species}` : "",
      tags.classes.length ? `Class: ${tags.subclasses.length ? `${tags.classes.join("/")} (${tags.subclasses.join("/")})` : tags.classes.join("/")}` : "",
      tags.background ? `Background: ${tags.background}` : "",
      tags.people ? `Origin: ${tags.people}` : "",
      character.equipment?.length ? `Equipment: ${character.equipment.map((e) => e.name).join(", ")}` : "",
      armed ? `Currently in hand: ${armed.name}` : "",
      spellWords(character) ? `Spells: ${spellWords(character)}` : "",
    ]
      .filter(Boolean)
      .join("\n")
    // Where the hero stands, so a bare "waits" is not told in the wrong place: Thalbern, hidden in a thicket on the bank,
    // "waits where he stands in the cabin".
    const floor = await floorOf(ports.content, args.turn).catch(() => undefined)
    const extras = floor && castHotspots(args.turn.hotspots, floor.cast, (id) => floor.places.some((p) => p.id === id))
    if (extras?.length) {
      scene.cast = [...scene.cast, ...extras.filter((h) => !scene.cast.some((c) => c.id === h.id)).map((h) => ({ id: h.id, name: h.label }))]
    }
    const apart = isApart(character, args.turn.characters)
    const where = apart ? "hidden aboard the boat that has left, away from everyone else" : floor ? spotWords(character, floor) : undefined
    const placed = !!args.judged && !!floor?.places.length && !apart
    const afloat = floor && !apart ? driftWords(floor) : undefined
    const hiddenOthers = args.turn.characters
      .filter((c) => c.id !== character.id && isHidden(c))
      .map((c) => c.name)
    const context = characterScript(args.turn, character.id).split(/\n\n+/).slice(-3).join("\n\n")
    const prompt = `A player has written what their hero does. Write it into the story as beats.

Hero:
${info}${where ? `\nWhere they are: ${where}. They are there unless the player's words move them.` : ""}${afloat ? `\n${afloat} No gangway or plank reaches it now: one who makes for it from ashore goes through the water or leaps, so tell no gangway.` : ""}${
      hiddenOthers.length ? `\nHidden from ${character.name}: ${hiddenOthers.join(", ")}. Never have ${character.name} watch, spot, or name these hidden characters unless the player's own words explicitly did.` : ""
    }${unheard ? `\n${unheard}` : ""}

Recent story:
${context}

The player's words for ${character.name}: """${playerInput.slice(0, 2000)}"""${
      target
        ? `\nThe player clicked on stage: ${target.kind} "${target.id}" (${target.label}).${target.kind === "npc" || extras?.some((h) => h.id === target.id) ? ` Use "to": "${target.id}" when ${character.name} addresses or approaches them. Do NOT put "${target.label}" (or their first name) inside spoken dialogue unless that name was already spoken aloud in the Recent story above — if they have not introduced themselves yet, speak without naming them.` : ""}`
        : ""
    }

Rules:
- Third person, present tense. Every action is "who": "${character.id}", and every spoken word is a line by "${character.id}".
- Keep every action the player gave, in the player's own words where they can stand. Add no action, appearance or description of gear the player did not give, and never an outcome: the game decides what comes of it. If the player writes a conditional follow-up assuming success (such as "once it gives, she goes in", "after forcing the lock, he grabs it", or "if the spell takes hold, she steps closer"), pushes past guards or a queue to reach a guarded person or object (such as "strides past the line to the sergeant's table and taps the book"), asserts a hidden detail or clue not yet established by the recent story (such as "the rack that looks newer" or "the secret catch" before any check found it), or asserts possession of an item not in Equipment or denied by the recent story (such as showing a stolen item after a failed roll), tell only the attempt, heading toward it, gesture, or intent — never state the unconfirmed outcome, conditional movement, getting past guards, touching the guarded object, hidden detail, or unowned item as fact.
- A plain act that nothing stands in the way of, such as sitting down, standing up, kneeling, opening an unlocked door within reach or picking up a loose thing beside them, is told done, not begun: "${character.name} sits down on the stone seat", never "moves to sit". Keep the thing where the recent story has it.
- NEVER replace a stranger description in the player's words (such as "the woman", "the robed woman", "the hulking soldier", "the shadowy man", or "the man") with a character's name: keep the player's wording in the text, and put their id only in "to" or "alsoTo". For a bare action ("stay hidden", "wait"), never name anyone in the text whose name has not already appeared in the Recent story above.
- When the player wrote quoted or direct speech, put those spoken words in a line exactly as written, fixing only spelling and punctuation. When the player describes speech indirectly without quotes (such as "introduce myself and ask about the relic" or "warn them about the guards"), write one brief, natural spoken line in ${character.name}'s voice that carries out only what the player asked (using ${character.name}'s own name when introducing themselves) and adds no unprompted claims or secrets. Keep one spoken sentence whole in one line, never split over two. Give no lines when the player did not speak.
- One action sentence, or two when the player gave more than one action. A sentence the player wrote out stays at most 10 words longer than their own, with no scenery added.
- A bare action of a word or two ("attack", "hide", "look around") becomes one sentence of 8 to 16 words that shows how the hero sets about it, in the voice of the recent story. It may name a weapon the hero carries, a target the story has set before them, or one thing the recent story or the places below already hold, and nothing else.${armed ? ` When the player attacks without naming a different weapon, use ${armed.name} (already in hand) — do not switch weapons.` : ""} It names the hero, shows the attempt and stops before whether it works. "hide" in a wine cellar might become "${character.name} ducks behind the stacked casks and goes still."
- When the hero gives, hands or passes something to someone, tell them holding it out: whether it is taken, and whether that person is near enough to take it, is not theirs to say.
- Keep the player's intent exactly, even when it deceives, threatens, steals or is cruel.
- Name the target with "to" (and "alsoTo" for multiple targets) whenever the hero speaks to, replies to, looks at, or acts on another listed character — including fellow heroes — EXCEPT when the hero is hidden or watching unseen ("private": true), where omitting "to" keeps the watched character unaware. Never set "to" or "alsoTo" to an NPC who has not yet appeared in the Recent story above (e.g., an NPC still off-stage or coming down stairs later); when the hero addresses "friends" or their companions, include only the fellow heroes present. Name the effect of an attack or spell when the action shows one.
- Never mention game mechanics, dice or rules.${
      spellWords(character)
        ? `\n- A spell the player names that is not in Spells, or of a level with no slot left, is not cast: the game tells why after. Tell ${character.name} reaching for magic, and never that the spell is cast or what it does.\n- When ${character.name} casts a spell, never tell of them speaking, chanting or whispering its words, or in what tongue, unless the player did: the game gives those words.`
        : ""
    }${placed ? ENDS_RULE : ""}

${storyRules(scene)}

Respond as JSON: { "beats": [...]${placed ? `, "ends": "a place's id"` : ""} }`
    try {
      const reply: { beats: StoryOutput; ends?: string } = (await generateObject({ prompt, schema: placed ? storyOutputObject.extend(endsField) : storyOutputObject, viewer: character.id })).object
      const beats = cleanStoryMetered(reply.beats, scene, by, ports.meter)
      if (beats.length) return { beats, ...(reply.ends ? { ends: reply.ends } : {}) }
    } catch (error) {
      console.error("[writeReply] Falling back to the player's words:", error)
    }
    return { beats: cleanStory([{ kind: "action", who: character.id, text: playerInput }], scene, by) }
  }

  return { writeReply }
}
