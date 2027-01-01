import { z } from "zod"
import type { GmPorts, TurnRecord } from "../ports"
import { APPROVAL_DISPOSITIONS, approvalBand } from "../story/companions"
import { type BanterPlan, filterBanterBeats, isHumanControlledPc, planPartyBanter, recordBanter } from "../story/banter"
import { storyOutputSchema } from "../story/beats"
import { cleanStoryMetered, type StoryScene } from "../story/clean"
import { type KnownFact, knowledgeNote } from "../story/knowledge"
import { namesHeard, unheardNote } from "../story/names"
import { storyRules } from "../story/prompt"
import { sceneStateNote, sceneTurnsOf } from "../story/scene-state"
import { characterScript, sceneFor } from "../story/turn"
import type { WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"
import { PLAYER_KNOWLEDGE_RULE } from "../utils/narrative-utils"
import { isApart } from "../utils/turn-actors"
import { isLocalWikiFinalEncounter } from "../wiki-adventures/characters"
import { premiseNote } from "../wiki-adventures/player-safety"

const banterOutputSchema = z.object({
  beats: storyOutputSchema,
  topic: z.string().max(80).optional(),
})

function companionProfile(character: TurnCharacter, worldState?: WorldState): string {
  const approval = worldState?.approval?.[character.id]
  const band = approval !== undefined ? approvalBand(approval) : undefined
  const disposition = band ? `${band} (${approval}): ${APPROVAL_DISPOSITIONS[band]}` : undefined
  return [
    `- ${character.name} (id: "${character.id}")`,
    character.race || character.archetype ? `  Role: ${[character.race, character.archetype].filter(Boolean).join(" ")}` : "",
    character.personality ? `  Personality: ${character.personality}` : "",
    character.background ? `  Background: ${character.background}` : "",
    character.motivation ? `  Motivation: ${character.motivation}` : "",
    character.appearance ? `  Appearance: ${character.appearance}` : "",
    disposition ? `  Current disposition toward the party: ${disposition}` : "",
  ]
    .filter(Boolean)
    .join("\n")
}

export function buildPartyBanterPrompt(args: {
  plan: BanterPlan
  encounterTitle: string
  narrative: string
  speakers: readonly TurnCharacter[]
  humans: readonly TurnCharacter[]
  allCharacters: readonly TurnCharacter[]
  scene: StoryScene
  worldState?: WorldState
  premise?: string
  knowledge?: KnownFact[]
  strangers?: boolean
  sceneFactsText?: string
  turnHistory?: readonly { story: TurnRecord["story"] }[]
}): string {
  const { plan, encounterTitle, narrative, speakers, humans, allCharacters, scene, worldState, premise, knowledge, strangers, sceneFactsText, turnHistory } = args
  const speakerProfiles = speakers.map((c) => companionProfile(c, worldState)).join("\n")
  const humanList = humans.length
    ? humans.map((h) => `- ${h.name} (id: "${h.id}"${h.appearance ? ` — ${h.appearance}` : ""})`).join("\n")
    : "None"

  // Respect stranger / unheard-name boundaries for every banter speaker.
  const unheardBlocks: string[] = []
  if (strangers) {
    const allStory = (turnHistory ?? []).flatMap((t) => t.story)
    const heard = namesHeard(knowledge, { story: allStory, characters: allCharacters })
    for (const speaker of speakers) {
      const note = unheardNote(heard, speaker, allCharacters)
      if (note) unheardBlocks.push(note)
    }
  }
  const knownBlocks: string[] = []
  if (knowledge?.length) {
    for (const speaker of speakers) {
      const note = knowledgeNote(knowledge, speaker)
      if (note) knownBlocks.push(note)
    }
  }
  const priorTopics = (worldState?.banterHistory ?? [])
    .map((h) => h.topic)
    .filter((t): t is string => Boolean(t))
    .slice(-6)

  const targetHuman = plan.targetHumanId ? humans.find((h) => h.id === plan.targetHumanId) : undefined
  const modeDirection =
    plan.mode === "dialogue"
      ? `Write a brief, natural unprompted exchange between ${speakers[0].name} and ${speakers[1].name} (2 to 3 beats total: one short action or opening line from ${speakers[0].name} to ${speakers[1].name}, then ${speakers[1].name}'s reply in character, optionally ending with a short follow-up line). Let them react to what they just saw or heard in "${encounterTitle}", notice a visible detail about each other, or share a wry aside while the party waits.`
      : `Write a brief, unprompted remark from ${speakers[0].name} toward ${targetHuman?.name ?? "the party"} (1 to 2 beats total: one brief action and one short spoken line noticing something in "${encounterTitle}" or opening a thread ${targetHuman?.name ?? "the player"} can answer or ignore).`

  return `You are writing a brief moment of unprompted party banter during an exploration scene in a tabletop RPG, like companions trading a quiet word while waiting or arriving in a new place.

${modeDirection}

CRITICAL RULES:
- ONLY the listed Banter Speakers may act or speak (${speakers.map((s) => `"${s.id}"`).join(", ")}).
- NEVER write a spoken line, reaction, gesture, or action for any Human-Controlled Hero (${humans.map((h) => h.name).join(", ") || "none"}). Leave the human hero's reaction completely to the player.
- Always set "to" (and "alsoTo" if addressing more than one) on every line and action beat so the stage turns speakers and listeners to face each other.
- Keep it concise and natural: 1 short sentence per spoken line, no speeches, no exposition dumps, no em dashes or semicolons.
- Ground every detail strictly in what the Scene Narrative shows. Do NOT invent new NPCs, items, doors, events, or outcomes, do NOT trigger rolls, and do NOT move the party on or resolve the scene.
- If a speaker has NOT heard another character's name (see UNHEARD NAMES below), they MUST NOT use that name — refer to them by a visible detail or role (e.g. "priest", "dwarf", "friend", "scholar", the compass-star, the gate-ward sigil, the soaked book).
- ${PLAYER_KNOWLEDGE_RULE}

Banter Speakers (ONLY these characters may act or speak):
${speakerProfiles}

Human-Controlled Heroes present (OBSERVING ONLY — NEVER write lines or actions for them):
${humanList}
${unheardBlocks.length ? `\n${unheardBlocks.join("\n")}\n` : ""}${premiseNote(premise) ? `\n${premiseNote(premise)}\n` : ""}${knownBlocks.length ? `\n${knownBlocks.join("\n")}\n` : ""}${sceneFactsText ? `\n${sceneFactsText}\n` : ""}${priorTopics.length ? `\nEarlier banter topics (do NOT repeat these): ${priorTopics.join("; ")}\n` : ""}
Scene Narrative ("${encounterTitle}"):
${narrative}

${storyRules(scene)}

Respond as JSON: { "beats": [...], "topic": "<2-5 word topic label>" }`
}

export function createPartyBanterService(ports: GmPorts) {
  async function runPartyBanter(args: { turnId: string; allowMidEncounter?: boolean }): Promise<{ added: number; speakers: string[] }> {
    const turn = await ports.store.getTurn({ turnId: args.turnId })
    if (!turn) return { added: 0, speakers: [] }

    const adventure = await ports.store.getAdventure({ adventureId: turn.adventureId })
    if (!adventure) return { added: 0, speakers: [] }
    const advMeta = adventure as typeof adventure & { status?: string; currentTurnId?: string }
    if (advMeta.status && advMeta.status !== "active") return { added: 0, speakers: [] }
    if (advMeta.currentTurnId && advMeta.currentTurnId !== turn._id) return { added: 0, speakers: [] }

    const runtime = ports.content.isWikiAdventure(adventure.settingId, adventure.planId)
      ? await ports.content.loadWikiRuntime(adventure.settingId, adventure.planId).catch(() => undefined)
      : undefined
    const artifacts = runtime?.artifacts
    const encounter = artifacts?.encounters[turn.encounterId]
    const isEnding = artifacts && encounter ? isLocalWikiFinalEncounter(artifacts, encounter.id) : Boolean(turn.isFinalEncounter)

    // One who rides apart from the others is not there to talk to.
    const everyone = turn.characters as TurnCharacter[]
    const characters = everyone.filter((c) => !isApart(c, everyone))
    const plan = planPartyBanter({
      turn: {
        _id: turn._id,
        order: turn.order,
        encounterId: turn.encounterId,
        mode: turn.mode,
        isFinalEncounter: turn.isFinalEncounter,
        reaction: turn.reaction,
        story: turn.story,
        characters,
      },
      worldState: adventure.worldState,
      isEnding,
      allowMidEncounter: args.allowMidEncounter,
    })
    if (!plan) return { added: 0, speakers: [] }

    const speakers = plan.speakerIds
      .map((id) => characters.find((c) => c.id === id))
      .filter((c): c is TurnCharacter => Boolean(c))
    const humans = characters.filter(isHumanControlledPc)
    if (!speakers.length) return { added: 0, speakers: [] }

    const allTurns = await ports.store.getTurns({ adventureId: adventure._id })
    const scene = await sceneFor(ports, turn)
    const narrative = characterScript(turn, speakers[0].id)
    const sceneFactsText = sceneStateNote({
      sceneTurns: sceneTurnsOf(allTurns, turn),
      characters,
      sceneFacts: turn.sceneFacts,
    })

    const prompt = buildPartyBanterPrompt({
      plan,
      encounterTitle: encounter?.title ?? turn.title,
      narrative,
      speakers,
      humans,
      allCharacters: characters,
      scene,
      worldState: adventure.worldState,
      premise: artifacts?.manifest.premise,
      knowledge: adventure.knowledge,
      strangers: artifacts?.manifest.strangers,
      sceneFactsText,
      turnHistory: allTurns,
    })

    const result = await ports.llm.generateObject({
      schema: banterOutputSchema,
      prompt,
      viewer: speakers[0].id,
    })

    const cleaned = cleanStoryMetered(result.object.beats, scene, { step: "banter" }, ports.meter)
    const allowedSet = new Set(plan.speakerIds)
    const humanSet = new Set(humans.map((h) => h.id))
    const safeBeats = filterBanterBeats(cleaned, allowedSet, humanSet)
    if (!safeBeats.length) return { added: 0, speakers: [] }

    // Re-check latest turn state right before commit so banter never races with a reply or scene change.
    const latestTurn = await ports.store.getTurn({ turnId: args.turnId })
    const latestAdv = await ports.store.getAdventure({ adventureId: turn.adventureId })
    if (!latestTurn || !latestAdv) return { added: 0, speakers: [] }
    const latestMeta = latestAdv as typeof latestAdv & { status?: string; currentTurnId?: string }
    if ((latestMeta.status && latestMeta.status !== "active") || (latestMeta.currentTurnId && latestMeta.currentTurnId !== latestTurn._id)) {
      return { added: 0, speakers: [] }
    }
    const stillValid = planPartyBanter({
      turn: {
        _id: latestTurn._id,
        order: latestTurn.order,
        encounterId: latestTurn.encounterId,
        mode: latestTurn.mode,
        isFinalEncounter: latestTurn.isFinalEncounter,
        reaction: latestTurn.reaction,
        story: latestTurn.story,
        characters: latestTurn.characters as TurnCharacter[],
      },
      worldState: latestAdv.worldState,
      isEnding,
      allowMidEncounter: args.allowMidEncounter,
    })
    if (!stillValid) return { added: 0, speakers: [] }

    const nextWorldState = recordBanter(latestAdv.worldState, {
      encounterId: plan.encounterId,
      turnOrder: plan.turnOrder,
      speakers: plan.speakerIds,
      ...(result.object.topic?.trim() ? { topic: result.object.topic.trim() } : {}),
    })

    await ports.store.mergeTurn({
      turnId: latestTurn._id,
      appendStory: safeBeats,
      updatedAt: Date.now(),
    })
    await ports.store.patchAdventure({
      adventureId: latestAdv._id,
      patch: { worldState: nextWorldState, updatedAt: Date.now() },
    })

    return { added: safeBeats.length, speakers: plan.speakerIds }
  }

  return { runPartyBanter }
}
