import { z } from "zod"
import type { GmPorts } from "../ports"
import { conditionWords, isHidden } from "../sheet/conditions"
import { dreadedBy, dreadHolds } from "../sheet/dread"
import { hitPointWords } from "../sheet/hit-points"
import { boundWords } from "../sheet/masters"
import { moveBudget } from "../sheet/moves"
import type { EncounterFloor } from "../sheet/placement"
import { aidPotions } from "../sheet/item-use"
import { sidesWords } from "../sheet/sides"
import { BASE_REACH, between, feetBetween } from "../sheet/space"
import { STANCES } from "../sheet/stand-spot"
import { spellWords } from "../sheet/spells"
import { statBlockLines } from "../sheet/stat-block-actions"
import { authoredText } from "../story/authored"
import type { StoryBeat } from "../story/beats"
import type { StoryScene } from "../story/clean"
import { companionApprovalPromptNote, npcGoalsPromptNote } from "../story/companions"
import { heroIdentityPromptNote } from "../story/identity-tags"
import { type KnownFact, knowledgeNote, PLAYED } from "../story/knowledge"
import type { WorldState } from "../story/world-state"
import { npcLimitsNote } from "../story/limits"
import { namesHeard, unheardNote } from "../story/names"
import { type RelationshipDecl, relationshipsNote } from "../story/relationships"
import { storyRules } from "../story/prompt"
import { characterStory, npcStory, storyNames, storyText } from "../story/render"
import { beatsField } from "../story/turn"
import type { Turn, TurnCharacter } from "../types/adventure"
import { CONTINUITY_RULE, FAILED_ROLL_RULE, KNOWLEDGE_RULE } from "../utils/narrative-utils"
import { hasFled, isDead, isDown } from "../utils/turn-actors"

// What an NPC's turn may be. "search" joins them only while someone hides from it (../sheet/hiding).
const NPC_ACTIONS = ["attack", "skill", "skip", "pass", "flee", "leave", "yield", "die", "other"] as const
type NpcAction = Omit<z.infer<typeof npcActionSchema>, "actionType"> & { actionType: (typeof NPC_ACTIONS)[number] | "search" }

const npcActionSchema = z.object({
  actionSummary: z.string(),
  ...beatsField,
  actionType: z.enum(NPC_ACTIONS).default("other"),
  moveTo: z.string().max(80).optional().describe("Where the NPC goes this turn: the id of a place or of someone here. Left out when it stays where it is"),
  stance: z.enum(STANCES).optional().catch(undefined).describe('How it stands to "moveTo" when that matters: "beside" it, "behind" it, in its "doorway", "blocking" the way to it, or "between" it and "against"'),
  against: z.string().max(80).optional().describe('Who or what "stance" is against, by id: whom it blocks, whom it hides from, or the other of the two it stands between'),
  effects: z
    .array(
      z.object({
        targetId: z.string(),
        equipmentToAdd: z
          .array(
            z.object({
              name: z.string(),
              description: z.string().optional(),
            })
          )
          .optional(),
      })
    )
    .optional(),
})

const npcActionOutcomeSchema = z.object({
  ...beatsField,
  effects: z.array(
    z.object({
      targetId: z.string(),
      equipmentToAdd: z
        .array(
          z.object({
            name: z.string(),
            description: z.string().optional(),
          })
        )
        .optional(),
    })
  ),
})

/**
 * Where an NPC on a floor may go on its turn, for its prompt and the menu its `moveTo` is picked from: the floor's named
 * places and everyone else here, each with how far off they are. One hidden by the Hide action is left out: it does
 * not know where they are. Any way nearer to one it is Frightened of is left out too (../sheet/dread). None when it has
 * no position.
 *
 * The Owlbear on the forest trail: "ferns (the thick ferns beside the trail, 53 feet away)", and "thalbern (Thalbern,
 * 58 feet away)" once Thalbern is no longer hidden.
 */
export function npcWays(npc: TurnCharacter, characters: readonly TurnCharacter[], floor: EncounterFloor): { ids: string[]; words: string } | undefined {
  const from = npc.position
  if (!from) return undefined
  const places = floor.places.filter((place) => !dreadHolds(npc, characters, place.at)).map((place) => ({ id: place.id, words: `${place.id} (${place.label}, ${Math.round(between(from, place.at))} feet away)` }))
  const others = characters.flatMap((other) =>
    other.id !== npc.id && other.position && !isDead(other) && !hasFled(other) && !isHidden(other) && !dreadHolds(npc, characters, other.position, BASE_REACH)
      ? [{ id: other.id, words: `${other.id} (${other.name}, ${Math.round(feetBetween(npc, other) ?? 0)} feet away)` }]
      : []
  )
  const ways = [...places, ...others]
  return ways.length ? { ids: ways.map((way) => way.id), words: ways.map((way) => way.words).join(", ") } : undefined
}

type NpcActionContext = {
  turn: Turn
  npc: TurnCharacter
  encounterContext?: { intro?: string; introSource?: string; instructions?: string; readers?: string[] }
  sectionContext?: { title?: string; summary?: string }
  sceneContext?: { title?: string; summary?: string }
  adventureOverview?: string
  knowledge?: KnownFact[]
  // The adventure's heroes start as strangers: the NPC reads whose names it has not heard.
  strangers?: boolean
  // What passed between this NPC and the heroes here in earlier scenes (../story/replay).
  replay?: string
  // What this NPC did in the scene's earlier rounds, as a script.
  earlier?: string
  // What this NPC saw and heard in the immediately preceding round of this scene.
  previousRound?: string
  // Optional engine world state so companions react by approval band and NPCs carry cross-scene goals.
  worldState?: Partial<WorldState>
  // Publicly settled acts, weapons/objects in hand, and scene escalations (../story/scene-state).
  sceneState?: string
  // Where everyone stands, in the engine's words (standingWords). None when the encounter has no floor.
  standing?: string
  // Parallel exploration: the hero whose beat this turn answers, while the others act at the same time.
  answering?: string
  // Authored pre-existing relationships known to this NPC at the start of the adventure.
  relationships?: readonly RelationshipDecl[]
}

/**
 * True when `beat` records speech or action performed by `npcId` during play (across `npc`, `roll`, and `round` steps,
 * excluding encounter intro). Used so an NPC always remembers what it already said or did inside a hero's roll outcome
 * or an earlier spotlight turn in the same round.
 */
export function isNpcOwnBeat(beat: StoryBeat, npcId: string): boolean {
  if (beat.by.step === "intro") return false
  if (beat.by.step === "npc" && beat.by.character === npcId) return true
  if (beat.kind === "line" && beat.speaker === npcId) return true
  if (beat.kind === "action" && beat.actor === npcId) return true
  return false
}

/**
 * Compact, deterministic situational awareness block built strictly from visible `StoryBeat`s (`npcStory` so
 * private beats never leak). Tells the NPC what it has already said/done this round across ALL steps (`roll`, `npc`,
 * `round`) and what visible developments occurred after its last speech/action.
 */
export function npcSituationalAwareness(turn: Pick<Turn, "story" | "characters">, npc: TurnCharacter): string {
  const names = storyNames(turn.characters)
  const visible = npcStory(turn.story, npc.id, names)
  const ownIndices: number[] = []
  for (let i = 0; i < visible.length; i++) {
    if (isNpcOwnBeat(visible[i], npc.id)) ownIndices.push(i)
  }
  if (!ownIndices.length) return ""
  const ownText = storyText(
    ownIndices.map((i) => visible[i]),
    names
  )
  if (!ownText) return ""
  const lastOwnIndex = ownIndices[ownIndices.length - 1]
  const since = visible.slice(lastOwnIndex + 1).filter((b) => b.by.step !== "intro" && b.kind !== "move")
  const sinceText = storyText(since, names)
  const addressedSince = since.some(
    (b) =>
      (b.kind === "line" && (b.to === npc.id || Boolean(b.alsoTo?.includes(npc.id)))) ||
      (b.kind === "action" && (b.target === npc.id || Boolean(b.alsoTo?.includes(npc.id))))
  )
  const parts = [
    `What ${npc.name} has ALREADY said or done earlier in this round (across rolls and turns — do NOT repeat, redo, or abruptly contradict this without showing why):`,
    ownText,
    sinceText
      ? `Visible developments since ${npc.name}'s last beat${addressedSince ? ` (${npc.name} was directly addressed)` : ""}:\n${sinceText}`
      : `No new visible events have occurred since ${npc.name} last acted or spoke this round. Prefer silent physical observation (pass/skip) unless a new escalation is explicitly required.`,
  ]
  return parts.join("\n")
}

/**
 * Parallel exploration: one NPC answers each hero's beat in turn, and the heroes often do the same thing. Bram was paid
 * for three beds and answered each "That's a bed upstairs, friend, with supper tonight and breakfast at dawn." The NPC
 * is told whose beat it answers and all it has said this round, so the second and third heroes get a short nod.
 */
export function answeringNote(turn: Pick<Turn, "story" | "characters">, npc: TurnCharacter, heroId: string): string {
  const hero = turn.characters.find((c) => c.id === heroId)
  if (!hero) return ""
  const said = storyText(
    turn.story.filter((b) => isNpcOwnBeat(b, npc.id)),
    storyNames(turn.characters)
  )
  const lead = `${npc.name} is answering ${hero.name}'s latest beat. The other heroes act at the same time, each answered on their own.`
  if (!said) return `${lead} ${npc.name} answers ${hero.name} alone.`
  return `${lead} What ${npc.name} has already said and done this round, to any of them:\n${said}\n${npc.name} answers ${hero.name} alone and says none of that again, in any words: no offer, price, welcome, warning or question it has already given. When ${hero.name} does what another hero already did, ${npc.name} gives a short nod to it in new words, and speaks only to what is new about ${hero.name}.`
}

/**
 * What heroes have said to this NPC this round with no word back, quoted beside its task. The rule on answering was one
 * of 25, and Haiku and Luna passed it over: told a lie by Poppen, Petra turned to Milos with what her notes gave her to
 * say. `answering` keeps it to the one hero this turn answers. Words said to two are answered once either has spoken, so
 * Beric does not say again what Eamon just did. In a fight a deed is answer enough. `met` is
 * whether the prompt shows earlier scenes with these heroes, which what they claim is held against: told she had asked
 * for her name to be passed on, Petra thanked Milos for it. Whom the NPC is told to ignore still goes unanswered:
 * Borina, there to whisper to Lyra alone, refused Thalbern aloud first. Nothing for an NPC that never speaks here.
 */
export function unansweredNote(turn: Pick<Turn, "story" | "characters" | "mode">, npc: TurnCharacter, answering?: string, met = false): string {
  if (npc.type === "npc" && npc.silent) return ""
  const names = storyNames(turn.characters)
  const raw = characterStory(turn.story, npc.id)
  const heard = npcStory(turn.story, npc.id, names)
  const speaks = new Set(turn.characters.filter((c) => c.type === "pc" && (!answering || c.id === answering) && !isDown(c) && !isHidden(c)).map((c) => c.id))
  const waiting = raw.flatMap((beat, i) => {
    if (beat.kind !== "line" || !speaks.has(beat.speaker)) return []
    const asked = [beat.to, ...(beat.alsoTo ?? [])]
    if (!asked.includes(npc.id)) return []
    const replied = raw.slice(i + 1).some((b) => b.kind === "line" && asked.includes(b.speaker) && (!b.to || b.to === beat.speaker || b.alsoTo?.includes(beat.speaker)))
    return replied ? [] : [i]
  })
  if (!waiting.length) return ""
  // How a roll made with those words went, such as that the NPC believes them, says how it answers.
  const went = raw.flatMap((beat, i) => (beat.kind === "roll" && heard[i].kind === "feature" && waiting.some((w) => w < i && (raw[w] as { speaker?: string }).speaker === beat.character) ? [i] : []))
  const said = storyText(
    [...waiting, ...went].sort((a, b) => a - b).map((i) => heard[i]),
    names
  )
  const how =
    turn.mode === "combat"
      ? `${npc.name} answers this in the fight, with what it does or with its first line.`
      : `${npc.name}'s first line this turn goes to whoever said this, and answers what they said.`
  const claims = met
    ? ` If they speak of something ${npc.name} said, asked for or promised before, find it under what ${npc.name} knows of earlier scenes. Where it was so, it stands by it. Where it was not, its first line says so, and it does not agree, thank them or go along.`
    : ""
  return `SAID TO ${npc.name.toUpperCase()} THIS ROUND, AND NOT ANSWERED YET:
${said}
${how} It may refuse, doubt, lie, or say it does not know, but it does not pass over them.${claims} Anything else it has to say or show comes after. One thing comes before all this: where its goal, NPC Behavior or the Encounter Instructions have ${npc.name} ignore someone, keep silent or not answer them, it does just that, and gives them no line. A creature with no speech answers in what it does.`
}

// What an NPC's turn reads. The round and the intro are as the NPC knows them: without the private beats and
// paragraphs it is not in, or the players' own words. The GM's notes stay whole, since they direct the GM.
export function buildNpcActionContext({ turn, npc, encounterContext, sectionContext, sceneContext, adventureOverview, knowledge, strangers, replay, earlier, previousRound, worldState, sceneState, standing, answering, relationships }: NpcActionContext): {
  contextString: string
  npcDetails: string
  // The absolute rules the GM notes set for this NPC, lifted out to sit beside the rule that the notes bind.
  noteRules: string
  // What heroes have said to this NPC with no word back (`unansweredNote`), to sit beside its task.
  unanswered: string
  npcEquipmentList: string
  playerCharacters: TurnCharacter[]
  alivePlayerCharacters: TurnCharacter[]
  deadPlayerCharacters: TurnCharacter[]
} {
  const names = storyNames(turn.characters)
  const narrativeContext = storyText(npcStory(turn.story, npc.id, names), names).split(/\n\n+/).slice(-12).join("\n\n")
  const intro = encounterContext?.introSource !== undefined ? authoredText(encounterContext.introSource, storyNames(turn.characters), npc.id) : encounterContext?.intro
  const playerCharacters = turn.characters.filter((character) => character.type === "pc")
  const alivePlayerCharacters = playerCharacters.filter((character) => !isDown(character))
  const deadPlayerCharacters = playerCharacters.filter(isDown)
  // Who the encounter puts with the party and who is a bystander, only where it marks someone (../sheet/sides).
  const sides = sidesWords(turn.characters.filter((character) => !isDead(character) && !character.fled))
  const bound = boundWords(npc, turn.characters)
  const heard = strangers ? namesHeard(knowledge, turn) : undefined
  const knownHeroIds = heard
    ? new Set(alivePlayerCharacters.filter((hero) => heard(npc.id, hero.id)).map((hero) => hero.id))
    : undefined
  const identityNote = heroIdentityPromptNote(alivePlayerCharacters, { knownHeroIds })
  const attitude = worldState?.attitudes?.[npc.id]
  const attitudeNote = attitude ? `Current Attitude toward the party: ${attitude}.` : ""
  const approvalNote = worldState ? companionApprovalPromptNote(worldState) : ""
  const goalNote = worldState ? npcGoalsPromptNote(worldState, [npc.id]) : ""
  const awarenessNote = answering ? "" : npcSituationalAwareness(turn, npc)
  // A fortune teller's notes say she reads each hero's past and errand from their sheet. Borina was given no sheet but
  // her own, and read Lyra the scholar as a singer, from the bard's song a moment before.
  const reads = encounterContext?.readers?.includes(npc.id)
    ? alivePlayerCharacters
        .flatMap((hero) => {
          const read = [hero.background && `Past: ${hero.background}`, hero.motivation && `Errand: ${hero.motivation}`].filter(Boolean).join(" ")
          return read ? [`- ${hero.name}: ${read}`] : []
        })
        .join("\n")
    : ""

  const contextString = [
    adventureOverview ? `Adventure Overview: ${adventureOverview}` : "",
    sectionContext && (sectionContext.title || sectionContext.summary) ? `Section Title: ${sectionContext.title || ""}\nSection Summary: ${sectionContext.summary || ""}` : "",
    sceneContext && (sceneContext.title || sceneContext.summary) ? `Scene Title: ${sceneContext.title || ""}\nScene Summary: ${sceneContext.summary || ""}` : "",
    intro ? `Encounter Intro: ${intro}` : "",
    encounterContext?.instructions ? `Encounter Instructions: ${encounterContext.instructions}` : "",
    npc.behavior ? `NPC Behavior: ${npc.behavior}` : "",
    sides ? `Sides: ${sides}` : "",
    identityNote || "",
    relationshipsNote(relationships, npc, turn.characters),
    attitudeNote || "",
    approvalNote || "",
    goalNote || "",
    // A creature a spell binds to another: who commands it (../sheet/masters).
    bound ? `Bound by a Spell: ${bound}` : "",
    reads ? `What ${npc.name} reads in each hero, though no one has told it. It hints at these, never says them outright, and never says a name it has not heard:\n${reads}` : "",
    knowledgeNote(knowledge, npc, PLAYED),
    replay ?? "",
    strangers ? unheardNote(namesHeard(knowledge, turn), npc, turn.characters) : "",
    earlier ? `What ${npc.name} did in earlier rounds of this scene. None of these lines is said again, and an action that failed is not tried again the same way:\n${earlier}` : "",
    sceneState || "",
    previousRound ? `Previous Round (what ${npc.name} saw and heard):\n${previousRound}` : "",
    narrativeContext ? `Recent Narrative:\n${narrativeContext}` : "",
    awarenessNote || "",
    answering ? answeringNote(turn, npc, answering) : "",
    standing
      ? `Where Everyone Stands:\n${standing}\nThese places and distances are the game's own. ${npc.name} can move ${moveBudget(npc, turn.characters)} feet on this turn before acting, and reaches 5 feet in melee unless a weapon says more. Plan what ${npc.name} can do from where they stand, and tell nothing that disagrees with these distances.`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n")

  const npcEquipmentList = npc.equipment?.map((equipment) => equipment.name).join(", ") || "None"
  const npcSpellsList = spellWords(npc) || "None"
  // What its stat block lets it do this turn, one line each: a breath not yet recharged is left out.
  const blockLines = statBlockLines(npc)
  const dreaded = dreadedBy(npc, turn.characters).map((other) => other.name)
  const npcDetails = `
NPC Details:
- Name: ${npc.name}
- Race: ${npc.race || "Unknown"}
- Archetype: ${npc.archetype || "Unknown"}
- Equipment: ${npcEquipmentList}
- Skills: ${npc.skills?.join(", ") || "None"}
- Spells: ${npcSpellsList}
${blockLines.length ? `- Stat Block, what it can do this turn:\n${blockLines.map((line) => `  - ${line}`).join("\n")}\n` : ""}- Health: ${hitPointWords(npc)}
- Conditions: ${conditionWords(npc) || "None"}${dreaded.length ? `. Frightened of ${dreaded.join(" and ")}, and cannot willingly move closer to them` : ""}
`

  return {
    contextString,
    npcDetails,
    noteRules: npcLimitsNote(npc),
    unanswered: unansweredNote(turn, npc, answering, !!replay),
    npcEquipmentList,
    playerCharacters,
    alivePlayerCharacters,
    deadPlayerCharacters,
  }
}

export function buildNpcActionPrompt(args: {
  contextString: string
  npcDetails: string
  noteRules?: string
  unanswered?: string
  npc: TurnCharacter
  alivePlayerCharacters: TurnCharacter[]
  deadPlayerCharacters: TurnCharacter[]
  scene: StoryScene
  // Where it may go on the floor, in words (`npcWays`), and the feet it can move. None with no floor.
  ways?: { words: string; feet: number }
  // It has had no turn in this scene before: it does not go on its way on this one.
  firstTurn?: boolean
  // Who hides from it and it has not found, by name (../sheet/hiding `hiddenFrom`). It may give its turn to searching.
  hidden?: string[]
  // The encounter settles whether this turn goes to searching for them. Left out, the NPC chooses.
  looks?: boolean
  // A bystander, who has no reason to think anyone hides here until the story gives it one.
  unsuspecting?: boolean
  // The scene is a fight, where hit points say who dies. Luna told a drake with 1 left dead of its wounds on its own turn.
  fight?: boolean
}): string {
  const hidden = args.hidden?.length ? args.hidden : undefined
  const hiders = hidden ? (hidden.length > 1 ? `${hidden.slice(0, -1).join(", ")} and ${hidden[hidden.length - 1]}` : hidden[0]) : ""
  const patients = args.deadPlayerCharacters.flatMap((hero) => {
    const potion = aidPotions(args.npc, hero)[0]
    return potion ? [{ hero, potion }] : []
  })
  const unavailable = args.deadPlayerCharacters.filter((c) => !patients.some(({ hero }) => hero.id === c.id))
  const targetable = args.alivePlayerCharacters.filter((character) => !hidden?.includes(character.name))
  return `You are the DM for a tabletop RPG. Given the following context, decide what action the NPC should take this turn. Be creative and act as a real DM would. Write the action as a few short beats.

${args.contextString}

${args.npcDetails}

YOUR TASK:
You are the DM. Your SOLE responsibility right now is to decide the action for ONE specific NPC.

**THE CURRENT NPC IS: ${args.npc.name}** (ID: ${args.npc.id}, Type: ${args.npc.type})

CRITICAL: When the NPC attacks or uses equipment, you MUST use ONLY the weapons and items listed in their Equipment above. Do NOT invent or reference weapons they don't have.${patients.length ? " You may also administer a fallen ally's own healing potion as listed below." : ""}
${statBlockLines(args.npc).length ? "\nCRITICAL: The NPC's Stat Block lines above are what it can do this turn, beside its Equipment. One of its stat block's actions that is not listed there is not ready, and is not used.\n" : ""}
CRITICAL: When the NPC casts spells, they may ONLY use spells marked as "Available" in their Spells list above. Spells marked as "Used (unavailable this encounter)" have already been cast and CANNOT be used again until the next encounter. If the NPC has no available spells, they must use physical actions or equipment instead.

CRITICAL: Pay close attention to the NPC's behavior and role. The NPC behavior section describes their specific responsibilities, motivations, and how they should act in this encounter. This is the most important context for determining their action.

CRITICAL: The NPC Behavior is binding, line by line. If it says the NPC says nothing, give no lines. If it says when the NPC acts, it acts only then and otherwise skips. If it says how the NPC fights, it fights that way: a fighter strikes with a weapon from their Equipment, a caster casts an Available spell from their Spells. An action that failed on an earlier turn is not tried again unchanged: change the approach, the weapon or the spell.

CRITICAL: The Encounter Instructions bind the NPC too. What they say does not happen, or that the NPC does not know, say or give, holds. The NPC gives no clue, location, secret, confession or reveal the instructions do not provide, and states no fact the story has not shown, such as who else is after something. When the instructions say an NPC does not know something or denies a tie, answer plainly that they do not know or were not told, never that they "cannot tell" or "cannot name" it. Prices, bids, sums and counts stay as the story has said them, and an item already sold or given away is not offered again.
${args.noteRules ? `\n${args.noteRules}\n` : ""}
${patients.length ? patients.map(({ hero, potion }) => `Unaided, ${hero.name} (${hero.id}) lies unconscious. When safe, move beside them and administer their own ${potion.name} as a Bonus Action. Use actionType "skill" and describe the attempt. Never attack a fallen hero.`).join("\n") : "**CRITICAL: Dead or unconscious player characters (at 0 hit points) cannot act and should be ignored. Do NOT target them with attacks or actions. Focus only on active, conscious player characters. If a character is dead or unconscious, the NPC should acknowledge this in their beats but not attempt to interact with them.**"}

**IMPORTANT: Before deciding the NPC's action, carefully review the 'Recent Narrative' to understand what has ALREADY happened. If a player character has already completed a task (like casting a spell, detecting magic, or performing an action), the NPC should react to that completed action appropriately. Do NOT ask the player to do something they have already done. Instead, the NPC should respond to what has been completed or ask for the next step in the process.**

${KNOWLEDGE_RULE}

Based on all the context provided, determine the most logical action for **${args.npc.name}** to take. The 'Recent Narrative' describes what other characters have already done. Do NOT repeat or continue actions for other characters. Your response must be exclusively about **${args.npc.name}**.
${args.unanswered ? `\n${args.unanswered}\n` : ""}
IMPORTANT: If the NPC would realistically speak during this action (conversations, negotiations, threats, commands, delivering a promised word or warning, etc.), give their words as lines. A non-speaking creature (like a mindless beast or monster), or an action that doesn't involve speaking (pure physical actions, stealth, watching quietly while another ally already spoke to a complying hero, etc.), has no lines.

STYLE AND FORMAT RULES:
- Write in present tense, third person.
- No markdown, no lists, no bullets.
- Do not use em dashes (—), en dashes, or semicolons. Use commas or periods instead.
- Keep sentences short and clear.
- **LENGTH**: At most 2 short sentences of action and narration, 40 words in all. Spoken lines are extra, kept brief (at most 2 short sentences, around 25 words per line, and at most 2 lines): give lines the Encounter Instructions script once, tightening long passages into brief natural speech without dropping facts. One action for the whole turn, not one between each line, unless scripted lines have an action between them.
- **ADDRESSEE CLARITY**: Set "to" on each spoken line (and "alsoTo" only when addressing multiple listeners together). Never switch addressees mid-line: use separate "line" beats with distinct "to" IDs when pivoting from one listener to another.
- **CONTINUITY & PRIORITY SHIFTS**: Remember what ${args.npc.name} just said or demanded in Previous Round and Recent Narrative. If new events force ${args.npc.name} to postpone or change a prior plan, show why instead of reversing abruptly without explanation.
- Say nothing this NPC has already said or done in the 'Recent Narrative', and do not describe again what it has already described.
- Only once this NPC itself has already voiced its demand, warning, or threat in an earlier beat (or another NPC beside it already delivered the same urge this round while the hero is actively complying without stalling), and the Encounter Instructions give it no further escalation yet, do NOT say the same demand or threat again in new words: set actionType to "pass" or "skip" and wait in a brief silent action (holding ground, watching, letting the silence hang), or leave "beats" empty if nothing visible changes. While this NPC still has an unvoiced demand, line, or escalation in the Encounter Instructions, NPC Behavior, or Recent Narrative, deliver it now. If the Encounter Instructions say the NPC presses for a decision when no new question is asked aloud, ask straight out on this turn instead of waiting in silence. Act on a threat only when the Encounter Instructions call for it.
- A question this NPC has asked that the player has not yet answered is not asked again, in any words. The NPC waits for the answer: the game asks the player.
- A question the players have already answered, in this scene or an earlier one, is not asked again either, even when the NPC Behavior or Encounter Instructions script it. The NPC acts on the answer they gave.
- When a player speaks to this NPC in the Recent Narrative and it has not replied yet, its first line answers that player, on what they said. Anything the Encounter Instructions or NPC Behavior have it bring up comes after. Silence is an answer only when the NPC Behavior keeps it silent.
- When a player is wrong about what this NPC did, said, asked or promised, it says so plainly, and never agrees to it. What it said earlier, shown under what it knows, is its memory: it speaks of that as past, as in "I told you no at the gate", and does not give the old line again as if new. When it does not know what the player means, it says that in its own voice. An NPC with a reason to lie may still lie.
- When a player asks this NPC something it knows, it answers now, in these lines, with what the Encounter Instructions give it. It never promises to tell, explain or show later, as in "Listen closely, and I will tell you." Answer and agreement can come in one turn: a player who agrees and asks gets the answer and the thanks together.
- An event the Encounter Instructions call for this turn may take up to 4 sentences.

If the NPC would realistically skip or pass their turn (e.g., waiting, observing, preparing, doing nothing), set actionType to "skip" or "pass" and write it as an action. Never narrate firing a bolt, loosing an arrow, swinging a weapon, or casting an offensive spell under "skip", "pass", or "other" — any attack must use actionType "attack" so the engine resolves the roll. For example:
- Skip: {"kind": "action", "who": "goblin-scout", "text": "The goblin scout stays hidden in the shadows, watching the party."}
- Pass: {"kind": "action", "who": "orc", "text": "The wounded orc takes a defensive stance, catching his breath."}

Examples:
- Speaking NPC: {"kind": "action", "who": "silas", "to": "lyra", "text": "Silas steps forward, his eyes scanning the area."}, {"kind": "line", "who": "silas", "to": "lyra", "delivery": "calm but firm", "text": "We need to do this quickly and quietly."}
- Non-speaking creature: {"kind": "action", "who": "dire-wolf", "to": "milos", "text": "The dire wolf snarls, its hackles raised, ready to pounce."}
- Physical action: {"kind": "action", "who": "guard", "text": "The guard silently draws his sword and blocks the exit."}

The NPC opens no way out of the scene that the Encounter Instructions do not give: no secret passage, no trail or sign left for the heroes to follow, no lead toward a place the encounter does not go.

If the NPC is away from the heroes and does nothing they could see or hear this turn, set actionType to "skip" and leave "beats" empty. Do not narrate that it stays where it is: a turn the heroes cannot perceive is not told.

${
  args.npc.yielded
    ? `${args.npc.name} has yielded and is out of the fight: they attack no one and take up no weapon again. They may speak, answer, plead or do as they are told. They do not run off unless the Encounter Instructions say they slip away.\n\n`
    : args.npc.type === "npc" && args.npc.neverYields
      ? `${args.npc.name} never surrenders, drops their weapon or raises their hands, whatever the odds.\n\n`
      : `If the NPC surrenders or yields this turn, and its behavior or the Encounter Instructions say it may, set actionType to "yield" and narrate it giving up: dropping its weapon, raising its hands. It is then out of the fight. It stays in the scene, attacks no one, and is no one's foe.\n\n`
}If the NPC runs away and leaves the scene for good, set actionType to "flee" and narrate them going. They are then out of the encounter and take no further turns. Use it only when they actually get away this turn, not for backing off or taking cover.

${
  args.firstTurn
    ? `This is ${args.npc.name}'s first turn in this scene. Short of running away, the NPC does not go on its way and leave on it: one that moves on does so on a later turn.`
    : `If the NPC goes on its way and leaves the scene for good this turn, unhurried, because its behavior or the Encounter Instructions say it moves on, set actionType to "leave" and narrate it going. It is then out of the encounter and takes no further turns.`
}
${
  args.ways
    ? `\nIf ${args.npc.name} goes anywhere this turn, set "moveTo" to where it goes: ${args.ways.words}. It walks up to ${args.ways.feet} feet toward it and stops there, so tell it going no farther. The game picks the way there and shows it, by a gangway, a door or the water, so tell where it goes and never how: no vaulting, leaping, climbing or swimming. For one that leaves, "moveTo" is the way it goes. Leave "moveTo" out when it stays where it is. When it matters how it stands there, "stance" says so: "behind" a crate or a friend, in a "doorway", "blocking" the way to a door or a person, or "between" two of them, with "against" the id of the one it blocks, hides from or stands before. The game finds the exact spot. One who bars a door goes to the door and blocks it: do not tell it standing in a way it has not gone to.\n`
    : ""
}
${
  hidden
    ? `${hiders} ${hidden.length > 1 ? "are" : "is"} hidden from ${args.npc.name}, who has not found them and does not know where they are. Until it finds them, ${args.npc.name} does not attack them, go to them, speak to them or look at where they hide, and its beats do not say where they are or that it has found them. ${
        args.looks === false
          ? "It does not look for them this turn."
          : `${args.unsuspecting && !args.looks ? `${args.npc.name} has no idea anyone is there, and searches only if the story has given it a reason, such as a noise it heard. ` : ""}${args.looks ? "This turn goes to searching the whole place once, whether or not it knows anyone is there" : "To look for them it gives its turn to searching"}: set actionType to "search" and tell it looking, listening or sniffing about, and stop before what it finds. The game rolls its Perception against their Stealth and tells whether it finds them.`
      }\n\n`
    : ""
}${
  args.fight
    ? `${args.npc.name} is alive, however badly hurt, and lives through this turn: in a fight only the game's damage kills. Do not tell them dying, dead or down for good.`
    : `If the NPC dies this turn of a wound, poison or curse the story has already given them, set actionType to "die" and narrate their death. They are then dead: they take no further turns and no one may describe them alive again.`
}

If the NPC's action involves giving items to a player character, include an "effects" array. Each object in "effects" should have a "targetId" (the ID of the character receiving items) and an "equipmentToAdd" array listing the items ({name: string, description?: string}).

Targetable Player Characters (alive and conscious): ${targetable.length || !hidden ? `${targetable.map((character) => character.name).join(", ")} (IDs: ${targetable.map((character) => character.id).join(", ")})` : "none it has found"}
${unavailable.length > 0 ? `\n\nIMPORTANT: The following player characters are DEAD or UNCONSCIOUS and should NOT be targeted: ${unavailable.map((character) => `${character.name} (${isDead(character) ? "Dead" : "Unconscious"})`).join(", ")}. The NPC should acknowledge their condition but not attempt to interact with them.` : ""}

${storyRules(args.scene)}

Respond as JSON. The 'beats' and 'actionSummary' fields must describe the action of **${args.npc.name}** and no one else.
{
  actionSummary: string, // e.g., "Faelar strums a tune on his lute to lighten the mood."
  beats: [...], // e.g., [{"kind": "action", "who": "faelar", "text": "Faelar notices the tension and pulls out his lute."}, {"kind": "line", "who": "faelar", "delivery": "jesting", "text": "A somber crowd for a festival!"}]
  actionType: "attack" | "skill" | ${hidden ? '"search" | ' : ""}"skip" | "pass" | "flee" | "leave" | ${args.npc.yielded || (args.npc.type === "npc" && args.npc.neverYields) ? "" : '"yield" | '}${args.fight ? "" : '"die" | '}"other",${args.ways ? "\n  moveTo?: string," : ""}
  effects?: [ { targetId: string, equipmentToAdd?: [{name: string, description?: string}] } ]
}`
}

export function buildNpcOutcomePrompt(args: {
  contextString: string
  npcDetails: string
  playerCharacters: TurnCharacter[]
  npcName: string
  actionSummary: string
  rollType: string
  result: number
  difficulty: number
  success: boolean
  scene: StoryScene
  // Attacks the engine has already resolved, in plain words: each hit or miss, its damage and how the target stands.
  attacks?: string[]
  // What a check or save did to hit points and conditions, already settled by the engine, in plain words.
  harm?: string[]
  // A spell the NPC cast, already resolved by the engine: its name, what it did in plain words, and for a utility
  // spell its own text, which binds what it can do. A stat block's action it used (a breath) is told the same way,
  // with the verb "uses".
  spell?: { name: string; facts: string[]; text?: string; verb?: string; targets?: string[] }
}): string {
  const playerCharacterNames = args.playerCharacters.map((character) => character.name)
  const playerCharacterDetails = args.playerCharacters
    .map((character) => {
      const status = isDown(character)
        ? `DEAD/UNCONSCIOUS (${isDead(character) ? "Dead" : "Unconscious"})`
        : `${hitPointWords(character)}${conditionWords(character) ? `, Conditions: ${conditionWords(character)}` : ""}`
      return `- ${character.name}: ${character.archetype || "Unknown"}, ${status}, Equipment: ${character.equipment?.map((equipment) => equipment.name).join(", ") || "None"}`
    })
    .join("\n")

  return `You are the DM for a tabletop RPG. Given the action, the dice roll result, and the context, write the outcome as a few short beats. Focus on the interacting characters. **Do not write any actions or lines for player characters.**

${args.contextString}

${args.npcDetails}

Player Character Details:
${playerCharacterDetails}

CRITICAL: Dead or unconscious player characters (marked as "DEAD/UNCONSCIOUS") cannot act and should NOT be targeted. Focus only on active, conscious player characters. If a character is dead or unconscious, acknowledge this in the beats but do not attempt to interact with them.

CRITICAL: When describing the NPC's attack or action, you MUST reference ONLY the weapons and items listed in their Equipment. Do NOT invent or reference weapons they don't have.

CRITICAL: You must ONLY reference elements that are explicitly mentioned in the encounter instructions, encounter intro, or existing narrative context. Do NOT invent new objects, people, events, or details that are not already established in the adventure plan.

IMPORTANT: If the NPC would realistically speak during this outcome (expressing success/failure, reactions, taunts, threats, etc.), give their words as a line. A non-speaking creature, or an outcome without speech, has no lines.

STYLE AND FORMAT RULES:
- Write in present tense, third person.
- No markdown, no lists, no bullets.
- Do not use em dashes (—), en dashes, or semicolons. Use commas or periods instead.
- Keep sentences short and clear.
- **LENGTH**: At most 2 short sentences, 40 words. Say what the action did and where it leaves the characters. Do not describe the wind-up, and do not describe again what the 'Recent Narrative' has already described. A spoken line, if there is one, is extra and brief (at most 1 or 2 short sentences, around 20 words).
- The NPC's action is the first beat, with its effect when one shows: an arrow, a slash, a spell.

RESTRICTIONS:
- Do not invent new named NPCs, magic items, secret passages, or new destinations outside the encounter
- Stay faithful to the characters, objects, and setting established in the encounter instructions, intro, and story so far
- You may describe natural reactions to ordinary established surroundings (doors, ropes, tables, lanterns) and spells or effects already settled in play

${KNOWLEDGE_RULE}

${CONTINUITY_RULE}

${args.success ? "" : `${FAILED_ROLL_RULE}\n\n`}Hit points and conditions are the game's: never give a number for them, and tell no wound or condition the game has not stated. If the NPC's action results in any characters receiving items, output an "effects" array: each entry has the "targetId" of who receives them and an \`equipmentToAdd\` array (each item as \`{name: string, description?: string}\`). Otherwise "effects" is empty.

NPC: ${args.npcName}
Player Characters: ${playerCharacterNames.join(", ")}
Action: ${args.actionSummary}
${args.spell?.targets ? `The measured targets override the intended action. Only these are in the effect: ${args.spell.targets.join(", ") || "none"}. Outside the effect: ${args.playerCharacters.filter((c) => !args.spell?.targets?.includes(c.name)).map((c) => c.name).join(", ") || "none"}. Do not describe the effect touching anyone outside it.` : ""}
${
  args.spell
    ? `${args.npcName} ${args.spell.verb ?? "casts"} ${args.spell.name}.${
        args.spell.facts.length
          ? `\nThe game has already rolled ${args.spell.verb ? "it" : "this spell"}:\n${args.spell.facts.map((line) => `- ${line}`).join("\n")}\nTell it exactly as stated: each hit, miss and save, and how each one stands after it. Add no other harm, healing or condition and undo none of it. When a target succeeds on a saving throw against a spell with no effect on a pass, never describe the spell taking hold, binding, paralyzing, or clamping down on them even briefly in an earlier beat; tell the cast and its failure to take hold together. Give no number.`
          : ""
      }${args.spell.text ? `\nThe spell does what its own text says and no more:\n"""${args.spell.text}"""\nIt changes no one's hit points or conditions.` : ""}`
    : args.attacks?.length
      ? `The game has already rolled this turn's attacks and their damage:\n${args.attacks.map((line) => `- ${line}`).join("\n")}\nTell each blow exactly as stated: the hit or the miss, and how the target stands after it. Add no other harm and undo none of it. Give no number.`
      : `Roll Type: ${args.rollType}\nRoll Result: ${args.result} (difficulty: ${args.difficulty}, success: ${args.success})\n${
          args.harm?.length
            ? `The game has already settled what this did to hit points and conditions:\n${args.harm.map((entry) => `- ${entry}`).join("\n")}\nTell it exactly as stated. Add no other harm, healing or condition and undo none of it. Give no number.`
            : "This roll changes no one's hit points or conditions. No one is wounded, healed, knocked down, knocked out or killed by it."
        }`
}

${storyRules(args.scene)}

Respond as JSON:
{
  beats: [...],
  effects: [ { targetId: string, equipmentToAdd?: [{name: string, description?: string}] } ]
}`
}

export function createNpcTurnGenerationService(ports: GmPorts) {
  const generateObject = ports.llm.generateObject.bind(ports.llm)
  // `viewer` is the NPC the prompt plays.
  // `ways` are the ids its move may name (`npcWays`), a menu where the NPC is on a floor. In a `fight` it may not choose to die,
  // and one who `neverYields` may not choose to surrender.
  // With `searches` "only", the encounter gives this turn to a search, so there is nothing to choose.
  async function generateNpcAction(prompt: string, viewer?: string, ways?: string[], searches?: boolean | "only", fight?: boolean, neverYields?: boolean): Promise<NpcAction> {
    const actions = searches === "only" ? (["search"] as const) : [...NPC_ACTIONS.filter((action) => !(fight && action === "die") && !(neverYields && action === "yield")), ...(searches ? ["search" as const] : [])]
    const schema = npcActionSchema.extend({
      ...(ways?.length
        ? {
            moveTo: z
              .enum(ways as [string, ...string[]])
              .optional()
              .describe(npcActionSchema.shape.moveTo.description ?? ""),
            against: z
              .enum(ways as [string, ...string[]])
              .optional()
              .catch(undefined)
              .describe(npcActionSchema.shape.against.description ?? ""),
          }
        : {}),
      actionType: z.enum(actions as unknown as [string, ...string[]]).default(searches === "only" ? "search" : "other"),
    }) as unknown as typeof npcActionSchema
    return (await generateObject({ prompt, schema: ways?.length || searches || fight || neverYields ? schema : npcActionSchema, viewer })).object
  }

  async function generateNpcOutcome(prompt: string, viewer?: string) {
    return (await generateObject({ prompt, schema: npcActionOutcomeSchema, viewer })).object
  }
  return { generateNpcAction, generateNpcOutcome }
}
