import { z } from "zod"
import type { GmPorts, Llm, TurnRecord } from "../ports"
import { itemWords } from "../sheet/items"
import { noOneToWorkOnNote } from "../sheet/creature-gated-spells"
import { enterCombat, hadCombatBeat, harmedOther, inCombat } from "../sheet/encounter-mode"
import { isHidden } from "../sheet/conditions"
import { type DifficultyMode, isPartyWiped, recordHonourWipe, resolveDeathRules } from "../sheet/difficulty"
import { type Drift, floorOf } from "../sheet/drift"
import { rollInitiative, surprisedByAmbush } from "../sheet/initiative"
import { boundWords } from "../sheet/masters"
import { spellWords } from "../sheet/spells"
import { spottedBy } from "../sheet/strangers"
import { applySlotEvent, slotOf } from "../sheet/turn-slot"
import type { StoryBeat, StoryOutput } from "../story/beats"
import { diffCharacters } from "../story/merge-turn"
import { cleanStoryMetered, type StoryScene } from "../story/clean"
import { type KnownFact, knowledgeNote, PLAYED } from "../story/knowledge"
import type { CrimeRuntimeState } from "../story/crime-state"
import type { WorldState } from "../story/world-state"
import type { EncounterHazards, HazardRuntimeState } from "../sheet/hazards-state"
import { aidPotions } from "../sheet/item-use"
import { type NamesHeard, namesHeard, unheardNote } from "../story/names"
import { type RelationshipDecl, relationshipsNote, relationshipTag } from "../story/relationships"
import { ENDS_RULE, endsField, storyRules } from "../story/prompt"
import { characterStory, privateTo, scriptLine, storyNames } from "../story/render"
import { heroReplay, npcReplay, placesOf } from "../story/replay"
import { sceneStateNote, sceneTurnsOf } from "../story/scene-state"
import { characterScript, sceneFor, storyOutputObject, storyProse, withShortWalk } from "../story/turn"
import type { TurnCharacter } from "../types/adventure"
import { PLAYER_KNOWLEDGE_RULE } from "../utils/narrative-utils"
import { standingWords } from "../sheet/placement"
import { effectiveFloor } from "../sheet/traversal"
import { tacticalMovementSummary } from "../sheet/traversal-preview"
import { type TraversalCreature, type TraversalMover } from "../sheet/traversal-solver"
import { type Lighting, lightingWords } from "../sheet/sight"
import { companyOf, hasFled, isAiControlledPc, isApart, isDead, isDown, isHumanPc, playsForMaster, takesTurn } from "../utils/turn-actors"
import type { RequiredRoll } from "../validations/roll-requirement-schema"
import { rollD20 } from "../utils/game-utils"
import { premiseNote } from "../wiki-adventures/player-safety"
import { createAdventureRollResultService, getEncounterInstructionsFromPlan } from "./adventure-roll-result-service"
import { createAdventureTurnReplyService } from "./adventure-turn-reply-service"
import { createLegendaryActionService } from "./legendary-action-service"
import type { WrittenReply } from "./narrative-generation-service"
import { createStrangerService } from "./stranger-service"
import { primaryReadingOf, readingStartsCombat } from "./roll-requirement-service"

// The character as a player knows them. Each line ends with a newline.
function characterSheet(character: TurnCharacter): string {
  const spells = spellWords(character)
  return `Name: ${character.name}
${character.archetype ? `Class/Archetype: ${character.archetype}\n` : ""}${character.race ? `Race: ${character.race}\n` : ""}${character.personality ? `Personality: ${character.personality}\n` : ""}${character.background ? `Background: ${character.background}\n` : ""}${character.motivation ? `Motivation: ${character.motivation}\n` : ""}${character.behavior ? `How they act: ${character.behavior}\n` : ""}${character.appearance ? `Appearance: ${character.appearance}\n` : ""}${character.specialAbilities?.length ? `Special Abilities: ${character.specialAbilities.join(", ")}\n` : ""}${spells ? `Spells: ${spells}\n` : ""}${character.skills?.length ? `Skills: ${character.skills.join(", ")}\n` : ""}${character.equipment?.length ? `Equipment: ${character.equipment.map((e) => e.name).join(", ")}\n` : ""}${
  character.sheet?.items?.length
    ? `Magic Items:\n${itemWords(character.sheet)
        .map((line) => `- ${line}\n`)
        .join("")}`
    : ""
}`
}

function buildAiPcIntentPrompt(
  character: TurnCharacter,
  narrative: string,
  sceneRoster: string,
  scene: StoryScene,
  premise?: string,
  lately: string[] = [],
  knowledge?: KnownFact[],
  unheard = "",
  led: string[] = [],
  bound?: string,
  idleSpells = "",
  exploration = false,
  sceneState = "",
  relationships?: readonly RelationshipDecl[],
  allCharacters?: readonly TurnCharacter[],
  replay = ""
): string {
  const paceRule = exploration
    ? "- This is an exploration scene outside combat, and a human player leads the party. Take a back seat: respond briefly and directly to whoever spoke to or called on you, assist with what they asked, and stay concise (one brief action or one short line). Do not take over the conversation, interrogate NPCs on your own, poke at unrelated objects, or push the scene forward ahead of the human players."
    : "- Move the scene forward. When the narrative offers a way on, such as a door to go through, someone leading the way, a deal to settle, or a question still unanswered, take it. Go no further than the narrative has gone: past a guard, a queue, a locked door or a price only once the story shows it cleared, and never on into the next place. This holds even when a hero played by a person breaks it first: follow them only once the story shows it worked."
  return `You are the PLAYER (not the GM) roleplaying as the character below. Players describe their character's intent and attempt only. The GM determines all outcomes, results, and perceptions.

Given the recent narrative, write as beats what the character does next: an action by "${character.id}" and, only when natural, one brief line in the character's voice. Write actions in third person. Be creative, stay in character, and keep the reply concise, 1-2 short sentences total.

Constraints:
- Read the narrative to identify what the character is expected to do, then describe them actively taking that action.
- When someone in the recent narrative has just spoken to the character or asked them something, such as their name or where they came from, answer that first, in the character's voice.
${paceRule}
${exploration ? "" : `- Disengage before leaving an active enemy's reach to avoid an Opportunity Attack. Use Cunning Action if available.
- Hide only when out of enemy sight and heavily obscured or behind three-quarters or total cover.`}
- Open no way out of the scene yourself. Do not search for, propose or lead the party toward a hidden passage, stair, tunnel, trail, fleeing figure or place that the recent narrative has not set before them now. A lead from earlier rounds stays behind unless the narrative brings it back. When a search or chase has found nothing, drop it and turn back to what the scene offers.
- A hero played by a person leads the party. When they have made a choice for it, such as which side to take, which way to go or what deal to strike, back it. The character may voice a doubt, but does not act against the choice or take the prize for themselves. Backing a side means helping it get what it wants: not staying its blade, not pleading for its rival, and not asking that the prize go to anyone but whom the person named. A choice made in an earlier round stands until that hero changes it, and it outranks the character's own sympathies.
- When the moment calls for a magical or special ability, describe the character casting the spell or invoking the power with visible effects. Do not repeat a spell, trick or question the character has already used in the recent narrative unless something has changed.
- Show concrete actions that others in the scene could observe.
- Act only on people and things the Recent Narrative or the list of others present shows. Do not invent anyone or anything to act on, and state no fact the narrative has not shown, such as who made a mark or what it means.
- Spend only coin and gear the character has, except to administer a downed ally’s own listed healing potion to them.
- Heal or tend only someone the saved character state shows hurt.
- Do not restate character traits, equipment, or special abilities unless they are directly relevant in this moment.
- Focus on what is happening now; avoid listing capabilities or background info.
- Do not use em dashes, en dashes, or semicolons. Use commas or periods instead.
- CRITICAL: Stop the narrative BEFORE any result, outcome, or feedback from the action.
- Do NOT describe what the character perceives, senses, learns, or discovers.
- Do NOT describe effects, reactions, or consequences of the action.
- ${PLAYER_KNOWLEDGE_RULE}
- GAME RULE: You are the PLAYER, not the GM. Players can only describe their character's INTENT and ATTEMPT. The GM (not you) determines outcomes, results, and what the character perceives. Never write the GM's part.

WRONG: "She casts detect magic and feels ancient vibrations emanating from the crate."
RIGHT: "She traces a complex sigil in the air, violet light gathering at her fingertips as she begins to cast detect magic."

WRONG: "He swings his sword and feels the blade connect with armor."
RIGHT: "He raises his blade and lunges forward with a powerful overhead strike."

Character:
${characterSheet(character)}
Others present in the scene: ${sceneRoster || "None"}
${idleSpells ? `${idleSpells}\n` : ""}${bound ? `\nBound by a Spell: ${bound}\n` : ""}${unheard ? `\n${unheard}\n` : ""}${relationships && allCharacters && relationshipsNote(relationships, character, allCharacters) ? `\n${relationshipsNote(relationships, character, allCharacters)}\n` : ""}${premiseBlock(premise)}${knownBlock(knowledge, character, PLAYED)}${replay ? `\n${replay}\n` : ""}${sceneState ? `\n${sceneState}\n` : ""}${led.length ? `\nWhat the heroes played by a person said and did in earlier rounds, most recent last. Any side they took there is the party's:\n${led.map((m) => `- ${m}`).join("\n")}\n` : ""}${lately.length ? `\nWhat ${character.name} did and said in earlier rounds, most recent last. Do something different now unless this moment truly calls for the same again, and ask no question already asked there:\n${lately.map((m) => `- ${m}`).join("\n")}\n` : ""}
Recent Narrative:
${narrative}

${storyRules(scene)}

Respond as JSON: { "beats": [...] }`
}

// The premise ends with a blank line, or is nothing, so a prompt without one reads as it did before. So do the
// character's own facts.
const premiseBlock = (premise?: string) => (premiseNote(premise) ? `\n${premiseNote(premise)}\n` : "")
const knownBlock = (knowledge: KnownFact[] | undefined, character: TurnCharacter, most?: number) => {
  const note = knowledgeNote(knowledge, character, most)
  return note ? `\n${note}\n` : ""
}

// The others in the scene. With `heard`, a hero whose name the character has not heard is marked so.
function buildSceneRoster(characters: TurnCharacter[], selfId: string, heard?: NamesHeard, relationships?: readonly RelationshipDecl[]): string {
  const self = characters.find((c) => c.id === selfId)
  return characters
    .filter((c) => c.id !== selfId && !hasFled(c) && !isDead(c))
    .map((c) => {
      if (isDown(c)) {
        const potion = self && aidPotions(self, c)[0]
        return potion ? `${c.name} (down, carries ${potion.name}. Prioritize moving beside them and administering their own potion as a Bonus Action.)` : `${c.name} (down)`
      }
      const hurt = typeof c.healthPercent === "number" && c.healthPercent < 50 ? ", badly wounded" : ""
      const led = c.type === "pc" && c.controlledBy !== "ai" ? " (a hero played by a person)" : ""
      const unheard = heard && c.type === "pc" && !heard(selfId, c.id) ? " (a stranger, name not yet heard)" : ""
      const bond = relationshipTag(relationships, selfId, c.id)
      const bondTag = bond ? ` (${bond})` : ""
      return `${c.name}${bondTag}${led}${unheard}${hurt}`
    })
    .join("; ")
}

export const actionSuggestionsSchema = z.object({
  suggestions: z
    .array(z.object({ label: z.string().min(1).max(60), text: z.string().min(1).max(600) }))
    .min(1)
    .max(4),
})
export type ActionSuggestion = z.infer<typeof actionSuggestionsSchema>["suggestions"][number]

export type ActionSuggestionOptions = {
  /** Where the character and visible others stand now (standingWords). */
  standing?: string
  /** Settled state of this scene (sceneStateNote). */
  sceneState?: string
  /** What this hero did and said in earlier rounds, to prevent repeating tics/actions. */
  lately?: string[]
  /** True when the encounter is in combat. */
  inCombat?: boolean
  /** True when the scene has a tight round budget or standoff where 1-minute+ spells cannot finish. */
  urgent?: boolean
  /** Authored pre-existing relationships known to the character (e.g. trusted old friend). */
  relationships?: readonly RelationshipDecl[]
}

function buildActionSuggestionsPrompt(
  character: TurnCharacter,
  narrative: string,
  allCharacters: TurnCharacter[],
  premise?: string,
  knowledge?: KnownFact[],
  heard?: NamesHeard,
  options?: ActionSuggestionOptions
): string {
  const unheard = unheardNote(heard, character, allCharacters)
  const idle = noOneToWorkOnNote(character, allCharacters)
  const lately = options?.lately ?? []
  const timingNote =
    options?.inCombat || options?.urgent
      ? "\n- Do NOT suggest spells or rituals that take 1 minute or longer to cast (such as Identify) during combat or a tense standoff."
      : ""
  return `You are helping a PLAYER (not the GM) choose what their character does next. Players describe their character's intent and attempt only. The GM determines all outcomes, results, and perceptions.

Given the recent narrative, offer 3 different things the character below could do now. Make them distinct approaches that fit this moment and this character, such as speaking to someone, a careful or clever move, and a bold action.

For each suggestion give:
- label: 2 or 3 words naming the choice, at most 20 characters, such as "Question the guard".
- text: the reply the player would send, 1-2 short sentences. Use third person for actions and put any dialogue in quotes, in the character's voice.

Constraints:
- Respond to what is happening now in the narrative. Name the people and things the character acts on.
- When someone in the recent narrative just spoke to ${character.name} or asked them a question, answer that person directly. When traveling companions nearby just traded remarks or banter, one of the 3 choices may naturally chime in on what they said (never assuming a reply from them), while the other choices explore or act elsewhere in the scene.
- Use only abilities, spells, skills, and equipment the character has. Spend or offer only coin the character has.
- Heal or tend only someone the saved character state shows hurt, and claim no wound the character does not have.
- Show concrete actions that others in the scene could observe.
- Vary phrasing and physical gestures across rounds: do not repeat the same mannerism or tic (such as adjusting spectacles) that ${character.name} already used in earlier rounds.
- Do not use em dashes, en dashes, or semicolons. Use commas or periods instead.
- Stop each text BEFORE any result, outcome, or feedback from the action.
- Do NOT describe what the character perceives, senses, learns, or discovers.
- Do NOT invent people, places, items, or facts that the narrative has not established. Act only on someone or something present now in this scene (never a boat, rail, room, or person already gone): never on "a man by the door" the narrative never showed.${timingNote}
- ${PLAYER_KNOWLEDGE_RULE}

Character:
${characterSheet(character)}
Others present in the scene: ${buildSceneRoster(allCharacters, character.id, heard, options?.relationships) || "None"}
${idle ? `${idle}\n` : ""}${unheard ? `\n${unheard}\n` : ""}${options?.relationships && relationshipsNote(options.relationships, character, allCharacters) ? `\n${relationshipsNote(options.relationships, character, allCharacters)}\n` : ""}${premiseBlock(premise)}${knownBlock(knowledge, character)}${options?.sceneState ? `\n${options.sceneState}\n` : ""}${
    options?.standing
      ? `\n${options.standing}\nWhat ${character.name} does must fit where they stand now: act only on places and objects actually here. If a hostile creature is within 5 feet, ranged attacks and ranged spell attacks roll with Disadvantage, so prefer melee, escaping a grapple, save-based spells, or moving clear.\n`
      : ""
  }${
    lately.length
      ? `\nWhat ${character.name} did and said in earlier rounds, most recent last. Do not repeat the same phrasing, gesture, or question:\n${lately.map((m) => `- ${m}`).join("\n")}\n`
      : ""
  }Recent Narrative:
${narrative}`
}

/** Recent narrative visible to `characterId` for action suggestions, falling back to the previous turn when the current turn opened quietly (e.g. `waitsOnAnswer`). */
export function suggestionNarrative(
  turns: readonly { order: number; encounterId: string; story: StoryBeat[]; characters: TurnCharacter[] }[],
  currentTurn: { order: number; encounterId: string; story: StoryBeat[]; characters: TurnCharacter[] },
  characterId: string
): string {
  const current = characterScript(currentTurn, characterId).trim()
  const visibleCount = currentTurn.story.filter((beat) => {
    const audience = privateTo(beat)
    return !audience || audience.includes(characterId)
  }).length
  if (current && visibleCount >= 2) return current
  const prev = turns
    .filter((t) => t.order < currentTurn.order)
    .sort((a, b) => b.order - a.order)[0]
  const prevScript = prev ? characterScript(prev, characterId).trim() : ""
  if (!prevScript) return current
  return current ? `${prevScript}\n\n${current}` : prevScript
}

/** A hero's own actions and spoken lines over the last few rounds, so suggestions vary phrasing and avoid repeating tics. */
export function recentHeroMoves(turns: readonly { order: number; story?: StoryBeat[] }[], currentOrder: number, characterId: string): string[] {
  return turns
    .filter((t) => t.order < currentOrder && t.order >= currentOrder - 4)
    .sort((a, b) => a.order - b.order)
    .flatMap((t) => t.story ?? [])
    .flatMap((b) =>
      b.kind === "action" && b.actor === characterId && b.by.step === "reply"
        ? [b.text]
        : b.kind === "line" && b.speaker === characterId && b.by.step === "reply"
          ? [`"${b.text}"`]
          : []
    )
    .slice(-8)
}

/** Which characters in the scene `characterId` may see in `standingWords` without leaking hidden strangers. */
export function visibleForStanding(
  characters: readonly TurnCharacter[],
  characterId: string,
  options?: { strangers?: boolean; story?: readonly StoryBeat[]; knowledge?: readonly KnownFact[] }
): TurnCharacter[] {
  if (characters.some((other) => other.id === characterId && isApart(other, characters))) return companyOf({ id: characterId }, characters)
  if (!options?.strangers) return [...characters]
  const seenIds = new Set<string>([characterId])
  for (const beat of options.story ?? []) {
    if (privateTo(beat)) continue
    if (beat.kind === "action") {
      seenIds.add(beat.actor)
      if (beat.target) seenIds.add(beat.target)
      for (const id of beat.alsoTo ?? []) seenIds.add(id)
    } else if (beat.kind === "line") {
      seenIds.add(beat.speaker)
      if (beat.to) seenIds.add(beat.to)
      for (const id of beat.alsoTo ?? []) seenIds.add(id)
    }
  }
  for (const fact of options.knowledge ?? []) {
    if (!fact.knownBy.includes(characterId)) continue
    for (const id of fact.knownBy) seenIds.add(id)
  }
  // One they noticed is seen by them even while hidden from everyone else.
  const spotted = spottedBy(characterId, [{ story: options.story }])
  return characters.filter((other) => other.id === characterId || other.type === "npc" || spotted.has(other.id) || (!isHidden(other) && seenIds.has(other.id)))
}

// Replies offered to a player for their own character's turn, three at most. Like the AI companion's intent, they are
// written from the narrative the players have read, never from the encounter's GM instructions. `context` is added
// to the prompt as it stands, such as the character's saved state. `premise` is the adventure's, which players know.
// `knowledge` is the adventure's facts, of which the prompt reads the character's own. With `strangers`, the adventure's
// heroes start as strangers, and `story`, the round so far, says which names the character has heard in it.
export async function suggestActions(
  llm: Llm,
  character: TurnCharacter,
  narrative: string,
  allCharacters: TurnCharacter[],
  context = "",
  premise?: string,
  knowledge?: KnownFact[],
  strangers?: { story: StoryBeat[] },
  options?: ActionSuggestionOptions
): Promise<ActionSuggestion[]> {
  const heard = strangers ? namesHeard(knowledge, { story: strangers.story, characters: allCharacters }) : undefined
  const prompt = buildActionSuggestionsPrompt(character, narrative, companyOf(character, allCharacters), premise, knowledge, heard, options) + context
  return (await llm.generateObject({ prompt, schema: actionSuggestionsSchema, viewer: character.id })).object.suggestions.slice(0, 3)
}

// The most rolls a companion makes in one turn: two Attack actions of two attacks, Horde Breaker, and a Hide.
const MAX_ROLLS_A_TURN = 6

export function createAiPcTurnService(ports: GmPorts) {
  // Where the companion stands and the foes it faces. Other heroes are left out: in Covert Cargo three strangers watch
  // the pier unaware of each other, and the companion learns of the others only as the story shows them. AI Thalbern
  // with no positions shot at Reinhard through the aft cabin, then charged him with a sword from 43 feet.
  const encounterArtifact = async (settingId: string, planId: string, encounterId: string): Promise<{ lighting?: Lighting; encounter?: EncounterHazards; judged?: boolean; placeOf?: (encounterId: string) => string | undefined }> => {
    if (!ports.content.isWikiAdventure(settingId, planId)) return {}
    const runtime = await ports.content.loadWikiRuntime(settingId, planId).catch(() => undefined)
    const entry = runtime?.artifacts.encounters[encounterId]
    return { lighting: entry?.lighting, encounter: entry, judged: !!entry?.judge, placeOf: runtime && placesOf(runtime.artifacts) }
  }
  const companionStanding = async (
    characters: TurnCharacter[],
    character: TurnCharacter,
    turn: { encounterId: string; drift?: Drift },
    lighting?: Lighting,
    extra?: { encounter?: EncounterHazards; hazards?: HazardRuntimeState; worldObjects?: import("../sheet/world-objects").WorldObjectsState; worldState?: import("../story/world-state").WorldState; combat?: boolean; spotted?: ReadonlySet<string> }
  ) => {
    const { encounterId } = turn
    const rawFloor = await floorOf(ports.content, turn).catch(() => undefined)
    const visible = characters.filter((other) => other.id === character.id || other.type === "npc" || extra?.spotted?.has(other.id))
    const floor = rawFloor
      ? effectiveFloor(rawFloor, {
          encounterId,
          encounter: extra?.encounter,
          characters: visible,
          hazards: extra?.hazards,
          worldObjects: extra?.worldObjects,
          worldState: extra?.worldState,
        })
      : undefined
    const tactical = floor
      ? tacticalMovementSummary({
          floor,
          mover: character as TraversalMover,
          characters: visible as readonly TraversalCreature[],
          fight: extra?.combat,
          lighting,
          hazards: extra?.hazards,
          encounterId,
          respectVisibility: true,
        })
      : undefined
    const parts = [floor ? standingWords(visible, floor) : undefined, tactical, lighting ? lightingWords(lighting, visible) : undefined].filter(Boolean)
    return parts.length ? parts.join("\n") : undefined
  }
  const generateObject = ports.llm.generateObject.bind(ports.llm)
  const { resolvePlayerRollNarrativeAndCharacters } = createAdventureRollResultService(ports)
  const { readTurnReply, applyReading } = createAdventureTurnReplyService(ports)
  const { afterHeroTurn } = createLegendaryActionService(ports)
  const { noticeStrangers } = createStrangerService(ports)
  const loadAdventurePlanForRuntime = ports.content.loadPlan.bind(ports.content)
  // The AI companion's move, as its own beats: what it does and, at times, says.
  async function generateAiPcIntent(args: {
    character: TurnCharacter
    narrative: string
    allCharacters: TurnCharacter[]
    scene: StoryScene
    premise?: string
    lately?: string[]
    knowledge?: KnownFact[]
    // What passed between the heroes and the NPCs here in earlier scenes, in this one's hearing (../story/replay).
    replay?: string
    heard?: NamesHeard
    led?: string[]
    // Where the companion and those it can see stand, in the engine's words (standingWords).
    standing?: string
    // Outside combat, the AI companion takes a back seat to the human players.
    exploration?: boolean
    // Settled state of this scene visible to this companion (../story/scene-state).
    sceneState?: string
    // Authored pre-existing relationships known to this companion.
    relationships?: readonly RelationshipDecl[]
    // What the companion meant to do and the rule it ran into, when the engine sent the plan back to choose again.
    refused?: { plan: string; why: string }
    // The encounter has a judge block, and the game goes by where everyone stands (../sheet/short-walk `walkTold`).
    judged?: boolean
  }): Promise<WrittenReply> {
    const roster = buildSceneRoster(args.allCharacters, args.character.id, args.heard, args.relationships)
    const unheard = unheardNote(args.heard, args.character, args.allCharacters)
    // A hero a spell binds to another does their bidding (../sheet/masters).
    const bound = boundWords(args.character, args.allCharacters)
    const idle = noOneToWorkOnNote(args.character, args.allCharacters)
    const placed = !!args.judged && !!args.scene.places?.length
    const prompt = `${buildAiPcIntentPrompt(args.character, args.narrative, roster, args.scene, args.premise, args.lately, args.knowledge, unheard, args.led, bound, idle, args.exploration, args.sceneState, args.relationships, args.allCharacters, args.replay)}${args.standing ? `\n\n${args.standing}\nWhat ${args.character.name} does fits where they stand: a target out of sight cannot be shot, and one farther than they can walk this turn cannot be reached in melee.` : ""}${args.refused ? `\n\n${args.character.name} was about to do this, and has not done it: ${args.refused.plan}\nThe rules do not allow it this turn: ${args.refused.why}\nTell a different turn that ${args.character.name} can take now, in place of that one, and do not mention the plan they gave up.` : ""}${placed ? `\n${ENDS_RULE}` : ""}`
    const object: { beats: StoryOutput; ends?: string } = (await generateObject({ prompt, schema: placed ? storyOutputObject.extend(endsField) : storyOutputObject, viewer: args.character.id })).object
    const beats = cleanStoryMetered(object.beats, args.scene, { step: "reply", character: args.character.id }, ports.meter)
    // Outside a fight one with nothing to do or say keeps quiet. In a fight a turn given to nothing is asked for again.
    if (!beats.length && !args.exploration) throw new Error(`Empty intent generated for AI companion ${args.character.name}`)
    return { beats, ...(object.ends ? { ends: object.ends } : {}) }
  }

  // The companion's own actions and lines in the last few rounds before this one, so it does not meet every scene with
  // the same spell, or ask Dmitri the same news three rounds running: each turn's prompt shows only that turn.
  async function earlierMoves(turn: { adventureId: string; order: number }, characterId: string): Promise<string[]> {
    const earlier = (await ports.store.getTurns({ adventureId: turn.adventureId })).filter((t) => t.order < turn.order && t.order >= turn.order - 4).sort((a, b) => a.order - b.order)
    return earlier
      .flatMap((t) => t.story ?? [])
      .flatMap((b) =>
        b.kind === "action" && b.actor === characterId && b.by.step === "reply"
          ? [b.text]
          : b.kind === "line" && b.speaker === characterId && b.by.step === "reply"
            ? [`said: “${b.text}”`]
            : []
      )
      .slice(-6)
  }

  // What the heroes played by a person said and did in the last few rounds before this one, as this character saw it.
  // Milos and Cassia, acting before Branka in a round, read only that round, defended Joran after she had sided with
  // Astrid in the round before, and the Key went his way.
  async function leadsEarlier(turn: { adventureId: string; order: number; characters: TurnCharacter[] }, characterId: string): Promise<string[]> {
    const leads = new Set(turn.characters.filter((c) => c.type === "pc" && !isAiControlledPc(c) && c.id !== characterId).map((c) => c.id))
    if (!leads.size) return []
    const names = storyNames(turn.characters)
    const earlier = (await ports.store.getTurns({ adventureId: turn.adventureId })).filter((t) => t.order < turn.order && t.order >= turn.order - 4).sort((a, b) => a.order - b.order)
    return characterStory(
      earlier.flatMap((t) => t.story ?? []),
      characterId
    )
      .flatMap((b) => ((b.kind === "action" || b.kind === "line") && b.by.step === "reply" && leads.has(b.by.character ?? "") ? [scriptLine(b, names, false)] : []))
      .slice(-6)
  }

  // An exploration turn the companion's move turns into a fight goes to combat, with fresh Initiative, as a player's
  // does (../orchestration/adventure `startCombatIfNeeded`). Merged, never written whole.
  // Runs `fn` alone among the turn's commits when the host runs beats side by side (../ports `TurnLocks`).
  const commit = <T>(turnId: string, fn: () => Promise<T>) => (ports.locks ? ports.locks.commit(turnId, fn) : fn())

  async function startCombat(turnId: string, instigatorId?: string): Promise<void> {
    const latest = await ports.store.getTurn({ turnId })
    if (!latest || inCombat(latest)) return
    const ambush = surprisedByAmbush(latest.characters as TurnCharacter[], instigatorId)
    const started = enterCombat(
      latest.characters as TurnCharacter[],
      (c, ctx) => rollInitiative(c, rollD20(), rollD20(), ctx),
      undefined,
      { surprised: ambush }
    )
    await ports.store.mergeTurn({ turnId, mode: started.mode, patchCharacters: diffCharacters(latest.characters as TurnCharacter[], started.characters), updatedAt: Date.now() })
  }

  async function processAiPcTurn(args: {
    turnId: string
    characterId: string
    adventure: {
      _id: string
      settingId: string
      planId: string
      knowledge?: KnownFact[]
      partyName?: string
      worldState?: WorldState
      hazards?: HazardRuntimeState
      crime?: CrimeRuntimeState
      difficulty?: DifficultyMode
    }
  }): Promise<void> {
    const { turnId, characterId, adventure } = args

    let turn = await ports.store.getTurn({ turnId })
    if (!turn) throw new Error("Turn not found")
    let character = (turn.characters as TurnCharacter[]).find((c) => c.id === characterId)
    const initialSlot = character ? slotOf(character) : null
    if (!character || !(isAiControlledPc(character) || playsForMaster(character)) || initialSlot?.phase === "complete" || !takesTurn(character)) {
      console.log("[AI PC] Skipping — character missing, not AI-controlled, already complete, or down:", characterId)
      return
    }

    // Read fresh adventure state so consecutive AI companions in the same round see each other's puzzle, lock, crime, and world-state updates.
    const liveAdv = await ports.store.getAdventure({ adventureId: turn.adventureId })
    let currentHazards = liveAdv?.hazards ?? adventure.hazards
    let currentCrime = liveAdv?.crime ?? adventure.crime
    let currentWorldState = liveAdv?.worldState ?? adventure.worldState
    let currentWorldObjects = liveAdv?.worldObjects
    let nowSeconds = liveAdv?.clock?.seconds
    const currentDifficulty = liveAdv?.difficulty ?? adventure.difficulty

    // A dying companion's turn is its Death Saving Throw, asked for as the round began: the engine rolls it below.
    const needsRollResolution = initialSlot?.phase === "awaiting_roll"
    const plan = await loadAdventurePlanForRuntime(adventure.settingId, adventure.planId)
    const { lighting, encounter, judged, placeOf } = await encounterArtifact(adventure.settingId, adventure.planId, turn.encounterId)

    const allTurns = await ports.store.getTurns({ adventureId: turn.adventureId })
    if (!needsRollResolution) {
      const hiddenOthers = new Set((turn.characters as TurnCharacter[]).filter((c) => c.id !== characterId && isHidden(c)).map((c) => c.id))
      const asked: Parameters<typeof generateAiPcIntent>[0] = {
        character,
        narrative: characterScript(turn, characterId),
        allCharacters: companyOf(character, turn.characters as TurnCharacter[]),
        scene: await sceneFor(ports, turn),
        premise: (await ports.content.heroPremise?.(adventure.settingId, adventure.planId, characterId)) ?? plan?.premise,
        lately: await earlierMoves(turn, characterId),
        knowledge: adventure.knowledge,
        replay: heroReplay(character, turn.characters as TurnCharacter[], { turns: allTurns, turn, placeOf }),
        heard: plan?.strangers ? namesHeard(adventure.knowledge, turn) : undefined,
        led: await leadsEarlier(turn as typeof turn & { characters: TurnCharacter[] }, characterId),
        standing: await companionStanding(turn.characters as TurnCharacter[], character, turn, lighting, {
          encounter,
          hazards: currentHazards,
          worldObjects: liveAdv?.worldObjects,
          worldState: currentWorldState,
          combat: inCombat(turn),
          spotted: spottedBy(characterId, sceneTurnsOf(allTurns, turn)),
        }),
        exploration: !inCombat(turn) && !playsForMaster(character) && (turn.characters as TurnCharacter[]).some((c) => isHumanPc(c) && takesTurn(c)),
        sceneState: sceneStateNote({
          sceneTurns: sceneTurnsOf(allTurns, turn),
          characters: turn.characters as TurnCharacter[],
          sceneFacts: turn.sceneFacts,
          viewer: characterId,
          hiddenIds: hiddenOthers,
        }),
        relationships: plan?.relationships,
        judged,
      }
      const settled = turn
      const actor = character
      const decide = async (refused?: { plan: string; why: string }) => {
        const { beats, ends } = await generateAiPcIntent({ ...asked, ...(refused ? { refused } : {}) })
        if (!beats.length) return undefined
        const intent = storyProse(beats)
        console.log("[AI PC] Intent for", actor.name, ":", intent)
        const reading = await readTurnReply({
          turn: settled,
          adventure: {
            settingId: adventure.settingId,
            planId: adventure.planId,
            partyName: liveAdv?.partyName ?? adventure.partyName,
            worldState: currentWorldState,
            hazards: currentHazards,
            crime: currentCrime,
          },
          characterPerformingAction: actor,
          narrativeAction: intent,
          ends,
        })
        // A spell or feature with nothing to throw goes the same way as a roll: the companion's turn resolves it just below.
        return { beats, intent, reading, primary: primaryReadingOf(reading) }
      }
      let decided = await decide()
      // A plan refused before it is tried costs a player nothing, and they choose again (../orchestration/adventure). So
      // does a companion, once. Nyx made for a stair she could not climb that turn, and stood still for the round.
      if (decided?.primary.kind === "ruling" && decided.primary.ruling.revise) {
        const { text, alternatives } = decided.primary.ruling
        const others = alternatives?.length && !text.includes("Alternative:") ? ` Alternatives: ${alternatives.join(" · ")}.` : ""
        decided = await decide({ plan: decided.intent, why: `${text}${others}` })
      }
      if (!decided) {
        console.log("[AI PC] Nothing to do or say, staying quiet:", actor.name)
        await commit(turnId, () => ports.store.mergeTurn({ turnId, patchCharacters: [{ id: actor.id, character: applySlotEvent(actor, { type: "complete" }), was: actor }], updatedAt: Date.now() }))
        return
      }
      const { beats, reading, primary } = decided
      const keepActionRulings = new Set(["Trap Already Spotted", "Trap Already Inert", "Secret Already Found", "Already Unlocked", "Already Open", "Still Hidden"])
      const refused = primary.kind === "ruling" && !keepActionRulings.has(primary.ruling.name)
      const visibleBeats = refused ? beats.filter((b) => b.kind !== "action") : reading.short ? withShortWalk(beats, actor, reading.short) : beats
      const rollRequirement =
        primary.kind === "roll" ? primary.roll : primary.kind === "cast" ? primary.cast : primary.kind === "feature" ? primary.feature : null

      // In one step, as a player's reply is, so no beat taken beside it lands between the companion's words and what they did.
      const over = await commit(turnId, async () => {
        await ports.store.submitReply({
          turnId,
          characterId,
          story: visibleBeats,
          rollRequirement: rollRequirement ?? undefined,
        })
        // A Bonus Action, and an action with no roll, leave their mark now. With no roll, submitReply marked the character complete.
        // A strike or a spell at someone starts the fight, before the roll is thrown.
        if (readingStartsCombat(reading)) await startCombat(turnId, characterId)
        const { fell } = await applyReading({ turnId, characterId, reading, rules: resolveDeathRules(plan?.playerDeath, currentDifficulty), lighting })
        // With no roll the companion's turn is over, and a Legendary creature may act on it (../sheet/legendary-actions).
        // So is it for one a blow dropped as they moved: what they meant to roll is lost.
        if (rollRequirement && !fell) return false
        await afterHeroTurn(turnId, characterId)
        await noticeStrangers(turnId)
        return true
      })
      if (over) return

      const refreshedAdv = await ports.store.getAdventure({ adventureId: turn.adventureId })
      if (refreshedAdv) {
        currentHazards = refreshedAdv.hazards ?? currentHazards
        currentCrime = refreshedAdv.crime ?? currentCrime
        currentWorldState = refreshedAdv.worldState ?? currentWorldState
        currentWorldObjects = refreshedAdv.worldObjects ?? currentWorldObjects
        nowSeconds = refreshedAdv.clock?.seconds ?? nowSeconds
      }

      turn = await ports.store.getTurn({ turnId })
      if (!turn) throw new Error("Turn disappeared while processing AI companion roll")
      character = (turn.characters as TurnCharacter[]).find((c) => c.id === characterId)
    }

    if (!character || slotOf(character).phase !== "awaiting_roll") {
      console.warn("[AI PC] Expected a pending roll but found none for", characterId)
      return
    }

    if (!plan || !Array.isArray(plan.sections)) throw new Error("Adventure plan not found or invalid")
    const encounterInstructions = getEncounterInstructionsFromPlan(plan, turn.encounterId)

    // A roll may leave another to make in the same turn: an Extra Attack, a Hide. The companion throws each in turn.
    for (let rolls = 0; rolls < MAX_ROLLS_A_TURN; rolls++) {
      const currentSlot = character ? slotOf(character) : null
      if (!character || currentSlot?.phase !== "awaiting_roll") break
      console.log("[AI PC]", character.name, "rolls for", currentSlot.required.rollType)
      const rolled = turn
      const rollResolution = await resolvePlayerRollNarrativeAndCharacters({
        turn: {
          _id: turn._id,
          encounterId: turn.encounterId,
          title: turn.title,
          story: turn.story,
          characters: turn.characters as TurnCharacter[],
          adventureId: turn.adventureId,
          order: turn.order,
          mode: turn.mode,
          isFinalEncounter: turn.isFinalEncounter,
          sceneFacts: turn.sceneFacts,
          drift: turn.drift,
        },
        sceneTurns: sceneTurnsOf(allTurns, turn),
        replayFor: (npc) => npcReplay(npc, rolled.characters as TurnCharacter[], { turns: allTurns, turn: rolled, placeOf }),
        character: character as TurnCharacter & { rollRequired: RequiredRoll },
        characterId,
        encounterInstructions,
        playerDeath: resolveDeathRules(plan.playerDeath, currentDifficulty).playerDeath,
        premise: plan.premise,
        knowledge: adventure.knowledge,
        strangers: plan.strangers,
        lighting,
        encounter,
        hazards: currentHazards,
        crime: currentCrime,
        worldState: currentWorldState,
        worldObjects: currentWorldObjects,
        nowSeconds,
      })

      // The roll's beats and the characters it changed are merged, never written whole, so a beat another hero commits
      // meanwhile is kept. A roll that hurt someone else, or was told as a fight, starts one.
      const before: TurnRecord = turn
      const newBeats = rollResolution.story.slice(before.story.length)
      await commit(turnId, async () => {
        await ports.store.mergeTurn({ turnId, appendStory: newBeats, patchCharacters: diffCharacters(before.characters as TurnCharacter[], rollResolution.characters), updatedAt: Date.now() })
        // The last hero standing may fall on a companion's own roll, such as a Death Saving Throw.
        const honourWipe =
          currentDifficulty === "honour" && !liveAdv?.honour?.failed && isPartyWiped(rollResolution.characters)
            ? recordHonourWipe(currentDifficulty, liveAdv?.honour, { encounterId: before.encounterId, turnOrder: before.order })
            : undefined
        if (rollResolution.hazards || rollResolution.crime || rollResolution.worldState || rollResolution.worldObjects || honourWipe) {
          await ports.store.patchAdventure({
            adventureId: before.adventureId,
            patch: {
              ...(rollResolution.hazards ? { hazards: rollResolution.hazards } : {}),
              ...(rollResolution.crime ? { crime: rollResolution.crime } : {}),
              ...(rollResolution.worldState ? { worldState: rollResolution.worldState } : {}),
              ...(rollResolution.worldObjects ? { worldObjects: rollResolution.worldObjects } : {}),
              ...(honourWipe ? { honour: honourWipe } : {}),
              updatedAt: Date.now(),
            },
          })
          if (rollResolution.hazards) currentHazards = rollResolution.hazards
          if (rollResolution.crime) currentCrime = rollResolution.crime
          if (rollResolution.worldState) currentWorldState = rollResolution.worldState
          if (rollResolution.worldObjects) currentWorldObjects = rollResolution.worldObjects
        }
        if (!inCombat(before) && (hadCombatBeat(newBeats) || harmedOther(before.characters as TurnCharacter[], rollResolution.characters, characterId))) await startCombat(turnId, characterId)
      })
      if (rollResolution.updatedHeroSheet) {
        await ports.store.keepHero({ adventureId: turn.adventureId, characterId, sheet: rollResolution.updatedHeroSheet })
      }
      turn = (await ports.store.getTurn({ turnId })) ?? { ...before, story: rollResolution.story, characters: rollResolution.characters }
      character = (turn.characters as TurnCharacter[]).find((c) => c.id === characterId)
    }
    // Where the companion now stands, one they have never met may notice them, or be noticed (../sheet/strangers).
    await commit(turnId, () => noticeStrangers(turnId))
  }
  return { generateAiPcIntent, processAiPcTurn }
}
