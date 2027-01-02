import { CROSSING, roadDeparture } from "../story/road"
import { activeEncounter, openingOf } from "../wiki-adventures/active-encounter"
import { z } from "zod"
import { createAdventureAccess } from "../access"
import type { AdventureRecord, GmPorts } from "../ports"
import { buildNextTurnFromProgression, isFinalEncounterById } from "../services/advance-turn-builder-service"
import { createAdvanceTurnFinalizationService } from "../services/advance-turn-finalization-service"
import {
  buildEncounterProgressionPrompt,
  buildRecentTurnHistory,
  buildRollInfo,
  buildTransitionsText,
  findEncounterInPlan,
  getEncounterTurnStatus,
  getRecentTurnsForContext,
  getSectionAndSceneContext,
} from "../services/advance-turn-prompt-service"
import { afterFight } from "../sheet/ammunition"
import { atRoundStart, isStable, killed, stable } from "../sheet/death"
import { isPartyWiped, recordHonourWipe, resolveDeathRules } from "../sheet/difficulty"
import { activeHotspots, hasActiveFoe, modeOf, nextModeContinuing } from "../sheet/encounter-mode"
import { adrift, berthed, carried, carriedThings, driftOn } from "../sheet/drift"
import { focusOn } from "../sheet/focus"
import { awardHazardLoot, type HazardCharacter, hazardsWords, passiveScan } from "../sheet/hazards"
import { settleFuse } from "../story/room-changes"
import { revealedHotspotIds } from "../sheet/hazards-state"
import { awardRoleplayInspiration, roleplayInspirationAwardSchema } from "../sheet/heroic-inspiration"
import { noticeBeats, noticedOnArrival } from "../sheet/hiding"
import { giveLoot, type LootGiven, lootDue } from "../sheet/loot"
import { isPartyPackEmpty } from "../sheet/party-pack"
import { paymentsField, purseWords, takePayments } from "../sheet/payments"
import { raisedTo } from "../sheet/milestone"
import { placeCharacters, sameFloor, standingWords } from "../sheet/placement"
import { lightingWords } from "../sheet/sight"
import { applyApprovalPatch, approvalPatchItemSchema, syncRecruitedCompanionVitals } from "../story/companions"
import { crimeNote, isJailEncounter, jailed, normalizeCrimeState } from "../story/crime-state"
import { expireCoatings } from "../sheet/poisons"
import { partyRest, playersChooseHitDice, restName, wakeStable } from "../sheet/rest"
import { sideOf } from "../sheet/sides"
import { roundTurns } from "../sheet/spell-rounds"
import { cameBack, ridingOn, stowawayBeats, stowedOn } from "../sheet/stowaways"
import { expireSummonsOnLongRest } from "../sheet/summoned"
import { advanceClock, advanceRestClock, advanceRoundClock, advanceTransitionClock, expireTimedSpellEffects, SECONDS_PER_HOUR } from "../sheet/time"
import { advanceWorldObjectsTime, worldObjectsPromptLines } from "../sheet/world-objects"
import { authoredStory, authoredText } from "../story/authored"
import type { StoryBeat } from "../story/beats"
import { cleanStory, cleanStoryMetered, withoutSaidAgain } from "../story/clean"
import { cleanLearned, learnedField, privateFacts } from "../story/knowledge"
import { evaluateImprovisedResolution, improvisedResolutionCandidateSchema } from "../services/improvised-exit"
import { createSceneJudge, isJudged } from "../services/scene-judge-service"
import { applyOpening, applyToldMoves, type Opening, roundMoves, stayedFrom, type ToldMove } from "../services/told-moves"
import { cleanSceneFacts, mergeSceneFacts, sceneFactsField, sceneTurnsOf } from "../story/scene-state"
import { leftFlags, recallBeats } from "../story/leaving"
import { gmFlagsOf, partedBeats, partedFlag, slainBeats } from "../story/judged"
import { heardNames } from "../story/names"
import { storyRules } from "../story/prompt"
import { lastStep, storyNames, storyText } from "../story/render"
import { beatsField, rescueIntro, roundBeats, sceneFor, storyProse, turnScript, waitsOnAnswer } from "../story/turn"
import { partyNameSchema } from "../story/party-name"
import { activeVariants, applyIntroVariants, applyWorldEffects, applyWorldStatePatch, evaluateCondition, isWorldStateEmpty, recordDeaths } from "../story/world-state"
import type { Turn, TurnCharacter } from "../types/adventure"
import type { AdventurePlan } from "../types/adventure-plan"
import { mapConvexTurnToTurn, rollD20, rollDie } from "../utils/game-utils"
import { dropPlayerPrompt } from "../utils/narrative-utils"
import { isDead, isDown, isDying } from "../utils/turn-actors"
import { validateAdventurePatch } from "../wiki-adventures/adventure-patch"
import { buildLocalWikiTurnCharacters, isLocalWikiFinalEncounter } from "../wiki-adventures/characters"
import { rescuedCharacters } from "../wiki-adventures/player-safety"
import { assembleGameplayContextPacket, buildWikiEncounterProgressionPrompt, type DecidedWay } from "../wiki-adventures/runtime-context"
import { type TransitionValidationResult, validatePacketTransition } from "../wiki-adventures/transition-validator"
import type { RuntimeArtifacts } from "../wiki-adventures/types"

const encounterProgressionSchema = z.object({
  nextEncounterId: z.string(),
  ...beatsField,
})

// `focus`: the id of a major plot point the round flags, which pulls the whole party in (../sheet/focus).
const focusField = { focus: z.string().optional().catch(undefined) }

// `yields`: the NPCs the round end tells surrendering, as the GM notes call for at that moment (Alaric at the crash in
// Mystery Cargo). The engine marks each yielded: out of the fight and no one's foe (../sheet/sides), but for one who `neverYields`.
export const wikiEncounterProgressionSchema = z.object({
  nextEncounterId: z.string(),
  ...beatsField,
  chosenPartyName: partyNameSchema.optional().catch(undefined),
  ...learnedField,
  ...sceneFactsField,
  adventurePatch: z.unknown().optional(),
  ...focusField,
  improvised: improvisedResolutionCandidateSchema.optional().catch(undefined),
  yields: z.array(z.string()).optional().catch(undefined),
  awardInspiration: roleplayInspirationAwardSchema.optional().catch(undefined),
  approvalPatch: z.array(approvalPatchItemSchema).max(6).optional().catch(undefined),
  ...paymentsField,
})

// The round end that tells nothing: the way on, what was learned, a line for the record, and any bounded world-state
// changes from the round (../wiki-adventures/runtime-context).
export const quietProgressionSchema = z.object({
  nextEncounterId: z.string(),
  ...learnedField,
  ...sceneFactsField,
  summary: z.string().optional().catch(undefined),
  adventurePatch: z.unknown().optional(),
  ...focusField,
  improvised: improvisedResolutionCandidateSchema.optional().catch(undefined),
  // What a hero's own look or search found, when the round left it untold. It says no more of the scene than that.
  found: z
    .array(z.object({ who: z.string(), text: z.string() }))
    .max(4)
    .optional()
    .catch(undefined),
  ...paymentsField,
})

// The round's ending as told: the GM's beats without a closing question to the players, which the game asks itself.
function tellRound(beats: StoryBeat[], playerNames: string[]): StoryBeat[] {
  const last = beats[beats.length - 1]
  if (last?.kind !== "narration") return beats
  const text = dropPlayerPrompt(last.text, playerNames)
  return text ? [...beats.slice(0, -1), { ...last, text }] : beats.slice(0, -1)
}

type RoundEndAdventure = Partial<Pick<AdventureRecord, "hazards" | "crime" | "worldObjects" | "clock" | "knowledge" | "partyName" | "worldState" | "arrivals" | "openThreads" | "partyPack" | "adventureSummaryMarkdown">>

/**
 * Where everyone stands at a round's end, for the narration prompt, in the engine's own words and the same on every
 * host. None when the encounter has no floor.
 */
export async function roundEndStanding(ports: GmPorts, adventure: { settingId: string; planId: string; hazards?: AdventureRecord["hazards"] }, turn: Turn) {
  // A boat that has cast off lies as far from its berth as this turn has it.
  const berth = await ports.content.floor?.(turn.encounterId)
  const floorNow = berth && adrift(berth, turn.drift)
  const spatialContext = await ports.content.spatialContext(
    adventure.settingId,
    adventure.planId,
    turn.encounterId,
    floorNow ? standingWords(turn.characters as TurnCharacter[], floorNow, { hazards: adventure.hazards, encounterId: turn.encounterId }) : undefined
  )
  return { berth, floorNow, spatialContext }
}

type RoundEndAsked = { quietly?: string; ask: { prompt: string; schema: typeof wikiEncounterProgressionSchema } }

/**
 * What the GM is asked as a round of an authored adventure ends: `ask` in full, and `quietly`, the shorter prompt a
 * round left on an NPC's question is asked first. D20 Bench asks its round-end tests with this too, so a test reads
 * what play reads.
 */
export async function roundEndAsk<T>(
  ports: GmPorts,
  args: {
    // Asks the game master while the judge is still being asked, on the guess that the scene goes on, as it mostly does.
    // Without it a judged round waits on one call and then the other. A guess that was wrong is thrown away.
    ahead?: (asked: RoundEndAsked) => Promise<T>
    artifacts: RuntimeArtifacts
    contentRef: Parameters<typeof assembleGameplayContextPacket>[0]["contentRef"]
    turn: Turn
    order: number
    turns: readonly { encounterId: string; story: StoryBeat[]; order?: number; characters: unknown }[]
    adventure: RoundEndAdventure
    standing: Awaited<ReturnType<typeof roundEndStanding>>
  }
) {
  const { artifacts, turn, adventure } = args
  const { berth, floorNow, spatialContext } = args.standing
  const encounterNow = activeEncounter(artifacts.encounters[turn.encounterId], adventure.worldState)
  const lightLine = encounterNow?.lighting ? lightingWords(encounterNow.lighting, turn.characters as TurnCharacter[]) : undefined
  const hazardLine = encounterNow ? hazardsWords(turn.encounterId, encounterNow, adventure.hazards, adventure.worldState?.flags) : ""
  const crimeLine = crimeNote(adventure.crime, turn.encounterId, storyNames(turn.characters))
  const worldObjLines = worldObjectsPromptLines(adventure.worldObjects, turn.encounterId, adventure.clock?.seconds ?? 0)
  const worldObjBlock = worldObjLines.length ? `Active World Objects:\n${worldObjLines.join("\n")}` : undefined
  const judging = isJudged(encounterNow, floorNow)
  const packet = assembleGameplayContextPacket({
    artifacts,
    judging,
    contentRef: args.contentRef,
    spatialContext: [spatialContext, lightLine, hazardLine, crimeLine, worldObjBlock].filter(Boolean).join("\n") || undefined,
    session: {
      adventureInstanceId: turn.adventureId,
      currentTurnOrder: args.order,
      narrativeSummary: undefined,
      currentTurn: turn,
      allTurns: args.turns.map((row) => ({
        encounterId: row.encounterId,
        story: row.story,
        order: row.order,
        characters: row.characters as TurnCharacter[],
      })),
      knowledge: adventure.knowledge,
      partyName: adventure.partyName,
      worldState: adventure.worldState,
      arrivals: adventure.arrivals,
      openThreads: adventure.openThreads,
      crime: adventure.crime,
    },
  })
  const scene = await sceneFor(ports, turn)
  const { legalTransitions, heldTransitions = [], rescue } = packet.graph
  // In a judged scene the way on is settled before the game master is asked, who then only tells it. A rescue that comes
  // whatever else has happened leaves nothing to judge.
  const held = new Set(heldTransitions.map((way) => way.toEncounterId))
  // The coins the heroes have to pay with. At the crossing the game takes the reading's price and the fare itself.
  const purses = turn.encounterId === CROSSING ? undefined : purseWords(turn.characters as TurnCharacter[], adventure.partyPack)
  const askedOn = async (decided: DecidedWay | undefined, slain: readonly TurnCharacter[] = [], parted: readonly TurnCharacter[] = []): Promise<RoundEndAsked> => {
    const leaving = decided?.way && !decided.held ? decided.way : undefined
    // Where the telling leaves people, asked for in the same call, with the ways on that open where the party stands.
    const openings: Opening[] = []
    if (floorNow) {
      for (const way of decided ? legalTransitions.filter((each) => each.toEncounterId === leaving) : legalTransitions) {
        const next = artifacts.encounters[way.toEncounterId]
        const opens = next && !next.rest ? await ports.content.floor?.(next.id) : undefined
        if (opens && sameFloor(floorNow, opens)) openings.push({ id: next.id, title: next.title, floor: opens, heroesStay: next.heroesStay })
      }
    }
    // One who goes with the boat is not among those the next scene opens on (../sheet/stowaways).
    const stowed = leaving && artifacts.encounters[leaving]?.stowaways ? stowedOn(floorNow, turn.characters as TurnCharacter[]) : []
    const whereabouts = roundMoves({ characters: (turn.characters as TurnCharacter[]).filter((c) => !stowed.includes(c) && !parted.includes(c)), mode: modeOf(turn), floor: floorNow, berth, openings })
    return {
      quietly: waitsOnAnswer(turn.story) && !rescue && !leaving ? buildWikiEncounterProgressionPrompt(packet, scene, { quiet: true, purses, decided }) : undefined,
      ask: {
        prompt: `${buildWikiEncounterProgressionPrompt(packet, scene, { purses, decided })}${whereabouts?.words ?? ""}${
          stowed.length ? `\nStill hidden aboard as it goes: ${stowed.map((c) => c.name).join(" and ")}. Nobody knows. Say nothing of where they are or of what becomes of them: the game tells them alone.\n` : ""
        }${slain.length ? `\nKilled as this round ends, by what the GM notes warned them of: ${slain.map((c) => c.name).join(" and ")}. Say nothing of them or of their death, and give them no move: the game tells it.\n` : ""}${parted.length ? `\nNot going with the others: ${parted.map((c) => c.name).join(" and ")}, who chose another way. Tell the rest setting out, and say nothing of them or of where they go: the game tells it.\n` : ""}${
          leaving && artifacts.encounters[leaving]?.preRestHours ? "\nHours pass before the next scene opens. In \"clearSceneFacts\", drop every settled fact that will no longer be true by then, such as the time of day or how long there is to wait.\n" : ""
        }`,
        schema: whereabouts ? (wikiEncounterProgressionSchema.extend(whereabouts.field) as unknown as typeof wikiEncounterProgressionSchema) : wikiEncounterProgressionSchema,
      },
    }
  }
  let guess: { asked: RoundEndAsked; answer: Promise<T> } | undefined
  let guessing: Promise<void> | undefined
  const { ahead } = args
  const onAsk =
    ahead &&
    (() => {
      // One that cannot be put together is no guess, and one thrown away may fail with nobody waiting on it.
      guessing = askedOn({ held: false }).then(
        (asked) => {
          const answer = ahead(asked)
          answer.catch(() => undefined)
          guess = { asked, answer }
        },
        () => undefined
      )
    })
  const verdict =
    judging && !rescue?.forced
      ? await createSceneJudge(ports)({
          encounter: encounterNow,
          turn: { ...turn, order: args.order },
          open: [...legalTransitions, ...heldTransitions].map((way) => way.toEncounterId),
          held,
          worldState: adventure.worldState,
          summary: adventure.adventureSummaryMarkdown,
          priorTurns: args.turns,
          floor: floorNow,
          final: true,
          onAsk,
        })
      : undefined
  // The flags this scene has just set may change what the next one opens on, which the game master is to stop short of.
  const taken = verdict?.way ? legalTransitions.find((way) => way.toEncounterId === verdict.way) : undefined
  const after = taken && applyWorldEffects(applyWorldEffects(adventure.worldState, { setFlags: verdict?.setFlags }), taken.sets)
  const opening = taken && openingOf(artifacts.encounters[taken.toEncounterId], after)
  const opens = opening && opening !== openingOf(artifacts.encounters[taken.toEncounterId], adventure.worldState) ? authoredText(opening, storyNames(turn.characters)).trim() : undefined
  const decided: DecidedWay | undefined = verdict && { way: verdict.way, held: !!verdict.way && held.has(verdict.way), improvised: verdict.improvised?.reason, opens, tells: verdict.tells }
  await guessing
  const among = (found: readonly { id: string }[] = []) => (turn.characters as TurnCharacter[]).filter((c) => found.some(({ id }) => id === c.id))
  const slain = among(verdict?.slain)
  const goesOn = decided && !decided.way && !decided.improvised && !decided.tells && !slain.length ? guess : undefined
  return {
    packet,
    scene,
    encounterNow,
    purses,
    verdict,
    // Where a judged scene's game master is to say the story goes: on, or here for another round.
    tellsOf: decided && (decided.held ? turn.encounterId : (decided.way ?? turn.encounterId)),
    ...(goesOn?.asked ?? (await askedOn(decided, slain, decided?.held ? [] : among(verdict?.parted)))),
    // The answer asked for ahead, where the scene does go on.
    answered: goesOn?.answer,
  }
}

export function createAdvanceTurn(ports: GmPorts) {
  const { assertAdventureAccessByTurn } = createAdventureAccess(ports)
  const generateObject = ports.llm.generateObject.bind(ports.llm)
  const { markAdventureCompleteWithoutNextEncounter, persistTurnAndFinalizeAdventure } = createAdvanceTurnFinalizationService(ports)
  const isLocalWikiAdventure = ports.content.isWikiAdventure.bind(ports.content)
  const loadWikiAdventureRuntime = ports.content.loadWikiRuntime.bind(ports.content)
  async function advanceTurn({ turnId, settingId, adventurePlanId }: { turnId: string; settingId: string; adventurePlanId: string }) {
    const userId = await ports.identity()
    if (!userId) {
      throw new Error("Unauthorized")
    }

    // Generate unique request ID for debugging
    const requestId = Math.random().toString(36).substring(7)
    console.log(`[advanceTurn:${requestId}] Starting advance turn for turnId:`, turnId)

    let shouldProcessNpcTurns = true // Initialize to true by default

    // 1. Fetch the turn from Convex and ensure the caller can access the adventure
    console.log(`[advanceTurn:${requestId}] Fetching turn data from Convex`)
    const { turn: turnData, adventure } = await assertAdventureAccessByTurn(userId, turnId)

    // Check if turn already exists to prevent duplicate processing
    const existingNextTurn = await ports.store.getTurnByOrder({
      adventureId: turnData.adventureId,
      order: (turnData.order || 0) + 1,
    })

    if (existingNextTurn) {
      console.log(`[advanceTurn:${requestId}] Turn already exists for next order, skipping duplicate processing`)
      return { status: "already_advanced", turn: existingNextTurn }
    }
    const turn = mapConvexTurnToTurn({ ...turnData, adventureId: turnData.adventureId.toString() })
    if (!turn) throw new Error("Turn not found")

    console.log(`[advanceTurn:${requestId}] Turn loaded:`, {
      turnId: turn.id,
      encounterId: turn.encounterId,
      order: turnData.order,
      beats: turn.story.length,
    })

    const footing = await roundEndStanding(ports, { settingId, planId: adventurePlanId, hazards: adventure.hazards }, turn)
    const { berth, floorNow, spatialContext } = footing
    if (spatialContext) {
      console.log(`[advanceTurn:${requestId}] Where everyone stands, for the narration prompt:\n${spatialContext}`)
    }

    if (isLocalWikiAdventure(settingId, adventurePlanId)) {
      const { definition, artifacts, contentRef } = await loadWikiAdventureRuntime(settingId, adventurePlanId)
      const allTurns = await ports.store.getTurns({ adventureId: turnData.adventureId })
      const currentTurnOrder = turnData.order || 1
      // A round left on an NPC's question goes straight to the player's answer, and what the GM would tell after it is
      // never shown (`roundEnd` below). So the GM is asked only the way on and what was learned, a third of the wait. The
      // facts must still be recorded: without them Wollandora gave her whole briefing again in The Midnight Summons. Should
      // it take a way out, or a hero be down and the rescue wait, the round is told after all, and the GM asked in full.
      const askGm = async ({ quietly, ask }: RoundEndAsked) => (quietly ? { quiet: (await generateObject({ prompt: quietly, schema: quietProgressionSchema })).object } : { full: (await generateObject(ask)).object })
      const { packet, scene, encounterNow, purses, verdict, tellsOf, quietly, ask, answered } = await roundEndAsk(ports, { artifacts, contentRef, turn, order: currentTurnOrder, turns: allTurns, adventure, standing: footing, ahead: askGm })
      const { quiet, full } = (await (answered ?? askGm({ quietly, ask }))) as { quiet?: z.infer<typeof quietProgressionSchema>; full?: z.infer<typeof wikiEncounterProgressionSchema> }
      const quietPatch =
        quiet?.adventurePatch && typeof quiet.adventurePatch === "object" && !Array.isArray(quiet.adventurePatch)
          ? { ...(quiet.adventurePatch as Record<string, unknown>), ...(quiet.summary ? { summaryDelta: quiet.summary } : {}) }
          : quiet?.summary
            ? { summaryDelta: quiet.summary }
            : {}
      const proposed =
        quiet && (verdict || quiet.nextEncounterId === turn.encounterId)
          ? {
              nextEncounterId: turn.encounterId,
              beats: (quiet.found ?? [])
                .filter((look) => turn.characters.some((c) => c.id === look.who && c.type === "pc"))
                .map((look) => ({ kind: "action" as const, who: look.who, text: look.text, private: true })),
              chosenPartyName: undefined,
              knowledge: quiet.knowledge,
              adventurePatch: quietPatch,
              focus: quiet.focus,
              improvised: quiet.improvised,
              sceneFacts: quiet.sceneFacts,
              clearSceneFacts: quiet.clearSceneFacts,
              payments: quiet.payments,
            }
          : (full ?? (await generateObject(ask)).object)
      // A reading is never permission to travel. Keep typed votes across rounds and
      // settle the single fare in the same atomic commit as the destination. Preserve
      // beats when the GM agrees on the destination and always keep adventurePatch.
      const fork = turn.encounterId === CROSSING && modeOf(turn) === "exploration" && !packet.graph.rescue
        ? roadDeparture(allTurns, turn.characters, adventure.partyPack)
        : undefined
      // A judged scene's way on is the game's too. A game master that told another is not shown.
      const settledNext = fork?.next ?? tellsOf
      const mistold = Boolean(settledNext && proposed.nextEncounterId !== settledNext)
      const settledResult = mistold ? { ...proposed, nextEncounterId: settledNext!, beats: [], focus: undefined } : proposed
      const llmResult = verdict ? { ...settledResult, nextEncounterId: verdict.way ?? turn.encounterId, improvised: undefined } : settledResult
      const told = tellRound(
        withoutSaidAgain(
          cleanStoryMetered(llmResult.beats, scene, { step: "round" }, ports.meter),
          [...allTurns.filter((row) => row._id !== turnId), turn].flatMap((row) => row.story as StoryBeat[])
        ),
        packet.outputContract.playerCharacterNames
      )
      const rescue = packet.graph.rescue?.transition
      const rescueForced = Boolean(packet.graph.rescue?.forced)
      // Validate any improvised objective resolution against legal open exits and settled engine evidence.
      let proposedNextId = llmResult.nextEncounterId
      if (!rescueForced && llmResult.improvised && proposedNextId !== turn.encounterId) {
        const scenePriorTurns = sceneTurnsOf(
          allTurns.map((row) => ({ encounterId: row.encounterId, story: row.story as StoryBeat[], order: row.order })),
          { encounterId: turn.encounterId, story: turn.story, order: currentTurnOrder }
        ).slice(0, -1)
        const verdict = evaluateImprovisedResolution({
          objective: encounterNow?.objective,
          allowedDestinationIds: packet.graph.legalTransitions.map((way) => way.toEncounterId),
          candidate: llmResult.improvised,
          turn,
          worldState: adventure.worldState,
          evidenceOptions: { priorTurns: scenePriorTurns, encounter: encounterNow },
        })
        if (!verdict.accepted) {
          console.warn(`[advanceTurn:${requestId}] Rejected unbacked improvised transition (${turn.encounterId} -> ${proposedNextId}): ${verdict.reason}`)
          proposedNextId = turn.encounterId
        } else if (verdict.destinationId) {
          proposedNextId = verdict.destinationId
        }
      }
      // A way out still waiting on the party is not taken: the party gathers for it instead (../sheet/focus).
      const gathering = rescueForced ? undefined : (packet.graph.heldTransitions ?? []).find((way) => way.toEncounterId === proposedNextId)
      let transition: TransitionValidationResult
      if (rescue && (rescueForced || proposedNextId === rescue.toEncounterId)) {
        console.log(`[advanceTurn:${requestId}] Rescue triggered: ${turn.encounterId} -> ${rescue.toEncounterId}`)
        transition = { allowed: true, kind: "transition", nextEncounterId: rescue.toEncounterId, transition: rescue }
      } else {
        transition = validatePacketTransition(packet, gathering ? turn.encounterId : proposedNextId)
        if (!transition.allowed) {
          throw new Error(`Wiki transition rejected: ${transition.rejectedReason} (${turn.encounterId} -> ${transition.nextEncounterId})`)
        }
        // A party with a hero down is rescued only when the encounter would otherwise go on. A fight already won or fled
        // follows its own transition. The GM was told of this rescue, so its telling stops where the rescue's intro begins.
        if (transition.kind === "continue" && rescue) {
          console.log(`[advanceTurn:${requestId}] Rescue triggered: ${turn.encounterId} -> ${rescue.toEncounterId}`)
          transition = { allowed: true, kind: "transition", nextEncounterId: rescue.toEncounterId, transition: rescue }
        }
      }
      let adventurePatch
      try {
        adventurePatch = validateAdventurePatch(llmResult.adventurePatch, transition)
      } catch (error) {
        console.warn(`[advanceTurn:${requestId}] Invalid wiki adventurePatch returned by AI; falling back to summary-only patch`, error)
        adventurePatch = validateAdventurePatch(
          {
            summaryDelta: storyProse(told),
          },
          transition
        )
      }
      // What the round taught: its private beats for those in them, then what the GM recorded. Where the heroes start
      // as strangers, every hero's name said aloud so far, for those who heard it.
      const knowledge = [
        ...privateFacts(turn.story, storyNames(turn.characters), currentTurnOrder),
        ...cleanLearned(llmResult.knowledge, scene, adventure.knowledge),
        ...(artifacts.manifest.strangers ? [...allTurns.filter((row) => row._id !== turnId), turn].flatMap((row) => heardNames(row.story, row.characters as TurnCharacter[])) : []),
      ]
      const currentEncounter = artifacts.encounters[turn.encounterId]
      const nextEncounter = activeEncounter(artifacts.encounters[transition.nextEncounterId], adventure.worldState)
      if (!nextEncounter) throw new Error(`Next encounter ${transition.nextEncounterId} missing from wiki artifacts`)
      const isTransition = transition.nextEncounterId !== turn.encounterId
      // The focus moment the next round opens on: the one the GM flags or the party gathers for, or the one still going.
      // A new encounter starts with none.
      const flagged = gathering?.toEncounterId ?? llmResult.focus
      const nextFocus = isTransition
        ? undefined
        : (focusOn(flagged, {
            current: turn.focus,
            characters: turn.characters as TurnCharacter[],
            hotspots: turn.hotspots,
            ways: [...packet.graph.legalTransitions, ...(packet.graph.heldTransitions ?? [])].map((way) => ({ id: way.toEncounterId, label: artifacts.encounters[way.toEncounterId]?.title ?? way.toEncounterId })),
          }) ?? turn.focus)
      // A new focus the GM flags keeps whoever the last one had already drawn in.
      if (nextFocus && turn.focus && nextFocus !== turn.focus) nextFocus.pulled = [...new Set([...turn.focus.pulled, ...nextFocus.pulled])]
      // Engine-observed NPC deaths from the completed round are recorded first, then bounded GM patch mutations,
      // then deterministic onLeave / transition.sets / onEnter effects (so authored guarantees always win).
      let nextWorldState = recordDeaths(adventure.worldState, turn.characters as TurnCharacter[], turn.encounterId, currentTurnOrder)
      nextWorldState = applyWorldStatePatch(nextWorldState, adventurePatch, {
        worldFlags: artifacts.manifest.worldFlags,
        settableFlags: gmFlagsOf(currentEncounter, !!verdict),
        factionEffects: currentEncounter?.factionEffects,
        presentNpcIds: (turn.characters as TurnCharacter[]).filter((c) => c.type === "npc").map((c) => c.id),
      })
      // The flags a judged scene sets for itself, before the way out's own effects.
      if (verdict) nextWorldState = applyWorldEffects(nextWorldState, { setFlags: verdict.setFlags })
      // Who rides on with a boat that has left, and who is back with the others (../sheet/stowaways).
      const { riding, back } = ridingOn({ from: currentEncounter, to: nextEncounter, leaving: isTransition, characters: turn.characters as TurnCharacter[], floor: floorNow, judged: verdict?.judged })
      const rideFlag = (nextEncounter.stowaways ?? currentEncounter?.stowaways)?.flag
      const rides = !!nextEncounter.stowaways && riding.size > 0
      if (rideFlag && !!nextWorldState.flags[rideFlag] !== rides) nextWorldState = applyWorldEffects(nextWorldState, { setFlags: { [rideFlag]: rides } })
      const approvalApplied =
        "approvalPatch" in llmResult && llmResult.approvalPatch?.length
          ? applyApprovalPatch(nextWorldState, llmResult.approvalPatch, {
              npcNames: {
                ...Object.fromEntries(Object.values(artifacts.characterSheets.npcs).map((e) => [e.sheet.id, e.sheet.name])),
                ...Object.fromEntries((turn.characters as TurnCharacter[]).map((c) => [c.id, c.name])),
              },
            })
          : undefined
      if (approvalApplied) nextWorldState = approvalApplied.worldState
      const approvalBeats: StoryBeat[] = (approvalApplied?.departures ?? []).map((dep) => ({
        kind: "feature",
        by: { step: "round", character: dep.npcId },
        character: dep.npcId,
        name: "Companion Departs",
        text: `${dep.name} has had enough (${dep.reason}) and leaves the party.`,
      }))
      if (isTransition) {
        for (const leave of currentEncounter?.onLeave ?? []) {
          if (!leave.to || leave.to === nextEncounter.id) {
            nextWorldState = applyWorldEffects(nextWorldState, leave)
          }
        }
        if (transition.transition?.sets) {
          nextWorldState = applyWorldEffects(nextWorldState, transition.transition.sets)
        }
        if (nextEncounter.onEnter) {
          nextWorldState = applyWorldEffects(nextWorldState, nextEncounter.onEnter)
        }
      }
      // Who leaves for another ending than the others, which is theirs to read as the story closes (../story/epilogue).
      const parted = isTransition && nextEncounter.id === verdict?.way ? (verdict.parted ?? []) : []
      if (parted.length) nextWorldState = applyWorldEffects(nextWorldState, { setFlags: Object.fromEntries(parted.map(({ id, to }) => [partedFlag(id), to])) })
      if (isTransition && nextEncounter.leaves) {
        const heroes = (turn.characters as TurnCharacter[]).filter((c) => c.type === "pc")
        nextWorldState = applyWorldEffects(nextWorldState, { setFlags: leftFlags({ ending: nextEncounter, encounters: artifacts.encounters, heroes, riding, parted, world: nextWorldState }) })
      }
      const elsewhere = new Set([...riding, ...parted.map(({ id }) => id)])
      // A boat whose flag is set goes on down the river as the round ends, and the bank with whoever stands on it falls
      // behind (../sheet/drift). The next encounter finds everyone where the set draws them.
      const cast = currentEncounter?.drift
      const drift = isTransition || !berth?.vessel ? undefined : cast && evaluateCondition(nextWorldState, { flag: cast.flag }) ? driftOn(cast, berth.vessel, turn.drift) : turn.drift
      const floorNext = berth && adrift(berth, drift)
      const step = { x: (drift?.x ?? 0) - (turn.drift?.x ?? 0), y: (drift?.y ?? 0) - (turn.drift?.y ?? 0) }
      const drifts = !isTransition && !!floorNow && !!floorNext && !!(step.x || step.y)
      const lying = drifts
        ? carriedThings({ hazards: adventure.hazards, worldObjects: adventure.worldObjects }, berth?.vessel, turn.encounterId, step)
        : { hazards: adventure.hazards, worldObjects: adventure.worldObjects }
      const nextVariants = isTransition ? activeVariants(nextWorldState, nextEncounter.variants) : undefined
      // A new encounter puts everyone where its floor stages them. Within one, each stays where they stand.
      const floor = isTransition ? await ports.content.floor?.(nextEncounter.id) : undefined
      // Whether the next encounter is on the same physical floor (including variant sets like the pier after the boat
      // leaves) with no rest in between: the scene goes on, bank positions carry over, and one hidden stays hidden.
      const sameSet = !nextEncounter.rest && sameFloor(floorNow, floor)
      // Encounter-scoped publicly settled scene facts: reconciled by the round-end GM, kept on the same encounter or a
      // continuous same-set transition, and cleared when moving to a new set.
      const nextSceneFacts =
        !isTransition || sameSet ? mergeSceneFacts(turn.sceneFacts, cleanSceneFacts(llmResult.sceneFacts), llmResult.clearSceneFacts ?? []) : []
      // What the judge has settled holds while the scene does.
      const nextJudged = !isTransition && verdict && Object.keys(verdict.judged).length ? verdict.judged : undefined
      const yields = new Set("yields" in llmResult ? (llmResult.yields ?? []) : [])
      const marked = (characters: TurnCharacter[]): TurnCharacter[] =>
        yields.size ? characters.map((character) => (character.type === "npc" && yields.has(character.id) && !character.neverYields && !isDead(character) ? { ...character, yielded: true as const } : character)) : characters
      const cameOff = isTransition
        ? buildLocalWikiTurnCharacters({
            artifacts,
            encounter: nextEncounter,
            // Fall back to the adventure owner (not whoever clicked advance) for a
            // userId-less PC, and carry the AI-companion marker across encounters.
            players: (turn.characters as TurnCharacter[])
              .filter((character): character is Extract<TurnCharacter, { type: "pc" }> => character.type === "pc")
              .map((character) => ({ userId: character.userId ?? adventure.ownerId, characterId: character.id, controlledBy: character.controlledBy })),
            existingPlayerCharacters: (turn.characters as TurnCharacter[]).filter((character) => character.type === "pc"),
            existingNpcs: marked((turn.characters as TurnCharacter[]).filter((character) => character.type === "npc")),
            sameSet,
            worldState: nextWorldState,
            skipNpcs: nextVariants?.skipNpcs,
            difficulty: adventure.difficulty,
            isFinalEncounter: isLocalWikiFinalEncounter(artifacts, nextEncounter.id),
          })
        : marked(turn.characters as TurnCharacter[])
            // One away for now (../utils/turn-actors `isAway`) stays: they come back as their spell ends.
            .filter((character) => !isDead(character) && !character.fled)
            // Initiative was rolled as the encounter began. Every round keeps that order.
            .sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
      // The coins the round's story says a hero paid leave their purse, or the Party Pack where it falls short.
      const paid = takePayments({ payments: purses ? llmResult.payments : undefined, characters: drifts ? carried(cameOff, floorNow, floorNext, step) : cameOff, partyPack: adventure.partyPack })
      const nextCharacters = paid.characters
      if (fork?.payer && isTransition && nextEncounter.id === fork.next) {
        const payer = nextCharacters.find(c => c.id === fork.payer)
        if (payer?.sheet) payer.sheet = { ...payer.sheet, copper: (payer.sheet.copper ?? 0) - fork.price }
      }
      // Entering the rescue encounter, or one marked `revive`, brings every hero who is down but not dead back to 1 hit
      // point. Then a dying hero's turn is their Death Saving Throw.
      const rescuing = isTransition && (artifacts.manifest.rescue?.encounterId === nextEncounter.id || !!nextEncounter.revive)
      // Where the next encounter is on the same set, the scene goes on: those it stages where the last one did stay
      // where they stood.
      const stood = floorNow ? berthed(turn.characters as TurnCharacter[], floorNow, floor) : (turn.characters as TurnCharacter[])
      const stayed = floor && berth && sameSet ? { ...stayedFrom(stood, berth), heroesStay: nextEncounter.heroesStay } : undefined
      const toldAway = mistold ? undefined : (proposed as { moves?: ToldMove[] }).moves
      // An NPC the round's telling moved within the scene is walked there, unless that telling is not shown (`roundEnd`).
      // Those a judged scene walks somewhere itself go there whatever the telling says of them.
      const sent = isTransition ? [] : (verdict?.moves ?? [])
      const walks = [...sent, ...(waitsOnAnswer(turn.story) ? [] : (toldAway ?? []).filter((move) => !sent.some(({ who }) => who === move.who)))]
      const moved = !walks.length ? undefined : applyToldMoves({ moves: walks, characters: nextCharacters, rollerId: "", turn, floor: floorNext, by: { step: "round" } })
      const unplaced = ({ position: _, ...rest }: TurnCharacter) => rest as TurnCharacter
      const standingOn = (on: NonNullable<typeof floor>) => {
        const spots = new Map(placeCharacters(nextCharacters.filter((c) => !elsewhere.has(c.id)), on, stayed).map((c) => [c.id, c]))
        return nextCharacters.map((c) => spots.get(c.id) ?? unplaced(c))
      }
      const placed = floor ? standingOn(floor) : isTransition ? nextCharacters.map(unplaced) : cameBack(moved?.characters ?? nextCharacters, back, currentEncounter?.stowaways?.ashore, floorNext)
      // Where the end of the round said each one is found as the scene goes on in the same place.
      const arriving = floor && stayed ? applyOpening({ moves: toldAway, arriving: placed, before: stood, floor }) : placed
      const returning = allTurns.some((row) => row.encounterId === nextEncounter.id)
      const livingHeroesAfter = arriving.filter((character) => character.type === "pc" && !isDead(character))
      const recoveredBeats: StoryBeat[] = []
      // When leaving a cleared location for a different location while at least one conscious hero travels with the
      // party, bind any still-dying PC's wounds before setting out so 6-second combat Death Saves never bleed into a
      // new district or travel scene.
      const leavingLocation =
        isTransition &&
        !hasActiveFoe(marked(turn.characters as TurnCharacter[])) &&
        !hasActiveFoe(arriving) &&
        Boolean(nextEncounter.locationId) &&
        nextEncounter.locationId !== currentEncounter?.locationId &&
        livingHeroesAfter.some((character) => !isDown(character))
      const tended = leavingLocation
        ? arriving.map((character) => {
            if (character.type !== "pc" || !isDying(character)) return character
            recoveredBeats.push({
              kind: "feature",
              by: { step: "round", character: character.id },
              character: character.id,
              name: "Stabilized",
              recovery: { kind: "stable", target: character.id, from: 0, to: 0 },
              text: `Before moving on, the party binds ${character.name}'s wounds; ${character.name} is Stable.`,
            })
            return stable(character)
          })
        : arriving
      const prevSeconds = adventure.clock?.seconds ?? 0
      const recover = (character: TurnCharacter, seconds: number, skippedSeconds = 0): TurnCharacter => {
        if (character.type !== "pc" || !isStable(character)) return character
        const result = wakeStable(character, (seconds - prevSeconds) / SECONDS_PER_HOUR, rollDie, prevSeconds)
        if (result.woke) {
          const hours = skippedSeconds >= SECONDS_PER_HOUR ? Math.max(1, Math.round(skippedSeconds / SECONDS_PER_HOUR)) : 0
          const prefix = hours === 1 ? "An hour later, " : hours > 1 ? `${hours} hours later, ` : ""
          recoveredBeats.push({
            kind: "feature", by: { step: "round", character: character.id }, character: character.id,
            recovery: { kind: "wake", target: character.id, from: 0, to: 1 },
            name: "Recovered", text: `${prefix}${character.name} regains consciousness with 1 hit point.`,
          })
        }
        return result.character
      }
      // Travel and authored downtime precede the rest. Only heroes awake at its start get the benefits.
      const travel = advanceTransitionClock(advanceRoundClock(adventure.clock, false).clock).clock
      const arrivalClock = !returning && nextEncounter.preRestHours ? advanceClock(travel, nextEncounter.preRestHours * SECONDS_PER_HOUR).clock : travel
      const standing = isTransition ? tended.map((c) => recover(c, arrivalClock.seconds)) : tended
      // A rest the adventure marks on the encounter is taken as it opens, the first time the party comes to it, and
      // told before its intro: what each hero regained.
      const rest =
        isTransition && !returning && nextEncounter.rest
          ? partyRest(standing, nextEncounter.rest, rollDie, { startSeconds: arrivalClock.seconds, hitDiceToSpend: playersChooseHitDice(standing), difficulty: adventure.difficulty })
          : undefined
      const longRestedIds =
        rest && nextEncounter.rest === "long"
          ? new Set(standing.filter((c) => c.type === "pc" && !isDead(c) && c.hitPoints > 0).map((c) => c.id))
          : undefined
      const expiredOnRest = rest && longRestedIds?.size ? expireSummonsOnLongRest(rest.characters, longRestedIds) : undefined
      const restedEntries = (rest?.rested ?? []).map((entry) => {
        const extra = (expiredOnRest?.expired ?? []).filter((item) => item.summonerId === entry.id).map((item) => item.fact)
        return extra.length ? { ...entry, facts: [...entry.facts, ...extra] } : entry
      })
      const rested: StoryBeat[] = restedEntries.map(({ id, facts, recovery }) => ({
        kind: "feature",
        by: { step: "intro", character: id },
        character: id,
        name: restName(nextEncounter.rest ?? "short"),
        ...(recovery ? { recovery } : {}),
        text: facts.join(" "),
      }))
      const restedCharacters = expiredOnRest?.characters ?? rest?.characters ?? standing
      const beforeRound = isTransition && rest ? restedCharacters.filter((character) => !character.fled) : restedCharacters
      // Within the encounter, as the round ends, lasting spells and ground hazards do what they do at a turn's end or start
      // (Acid Arrow's burn, Spirit Guardians, fire/acid surfaces, timed surface decay), told after the round's story.
      const settledHazards = settleFuse(turn.encounterId, lying.hazards, nextSceneFacts)
      const turned = isTransition
        ? undefined
        : roundTurns({
            characters: beforeRound,
            d20: rollD20,
            roll: rollDie,
            rules: resolveDeathRules(artifacts.manifest.playerDeath, adventure.difficulty),
            floor,
            hazards: settledHazards,
            encounterId: turn.encounterId,
          })
      if (turned) nextWorldState = recordDeaths(nextWorldState, turned.characters, turn.encounterId, currentTurnOrder)
      // One who walked into a death they were warned of (../story/judged) is dead whatever the adventure's rule on death,
      // and keeps a place in the cast for the round it is told in.
      const slain = new Set(verdict?.slain?.map(({ id }) => id))
      const standingYet = turned ? turned.characters.filter((character) => !isDead(character) && !character.fled) : beforeRound
      const settled = slain.size ? standingYet.map((character) => (slain.has(character.id) ? unplaced(killed(character)) : character)) : standingYet
      const rescued = rescuing ? rescuedCharacters(settled) : settled
      // Once no foe stands, each hero picks up what they threw and gathers half the ammunition they spent. Leaving the
      // encounter while foes still stand loses what lies there (../sheet/ammunition).
      // Who stands as the round ends: those the GM marked yielded, then what the lasting spells did as it turned.
      const roundEnded = marked(turn.characters as TurnCharacter[]).map((character) => (slain.has(character.id) ? settled : turned?.characters)?.find((after) => after.id === character.id) ?? character)
      const foesStand = roundEnded.some((character) => sideOf(character) === "foe" && !isDead(character) && !character.fled && !isDown(character))
      const nextFoesStand = hasActiveFoe(rescued)
      const stillFighting = !isTransition && nextModeContinuing(turn, roundEnded) === "combat"
      const elapsed = isTransition ? arrivalClock : advanceRoundClock(adventure.clock, stillFighting).clock
      const clock = rest && nextEncounter.rest ? advanceRestClock(elapsed, nextEncounter.rest).clock : elapsed
      // Only skip time when no one can act. Each Stable hero has their own deadline.
      const scheduled = isTransition ? rescued : rescued.map((c) => recover(c, clock.seconds))
      const living = scheduled.filter((c) => c.type === "pc" && !isDead(c))
      const waitUntil = !foesStand && !nextFoesStand && living.length && living.every(isStable)
        ? Math.min(...living.map((c) => c.deathSaves!.wakeAtSeconds!))
        : clock.seconds
      const nextClock = waitUntil > clock.seconds ? advanceClock(clock, waitUntil - clock.seconds).clock : clock
      const awake = nextClock === clock ? scheduled : scheduled.map((c) => recover(c, nextClock.seconds, nextClock.seconds - clock.seconds))
      // A poison coating whose minute has run dries as the next round opens (../sheet/poisons).
      const reopened = awake
        .map(atRoundStart)
        .map((character) => (character.sheet?.coated ? { ...character, sheet: expireCoatings(character.sheet, currentTurnOrder + 1) } : character))
      const fought = reopened.map((character): { character: TurnCharacter; told?: string } =>
        character.type === "pc" && !slain.has(character.id) && !stillFighting && (!foesStand || isTransition) ? afterFight(character, !foesStand) : { character }
      )
      const opening = fought.map((entry) => entry.character)
      const gathered: StoryBeat[] = fought.flatMap(({ character, told }) => (told ? [{ kind: "feature" as const, by: { step: "round" as const, character: character.id }, character: character.id, name: "Gathered", text: told }] : []))
      // A new encounter opens on its intro, read as beats for the characters who are in it. One the party has played
      // before does not read it again: they know the place, and the round's own story has brought them back.
      const nextScene = isTransition ? await sceneFor(ports, { encounterId: nextEncounter.id, characters: opening }) : scene
      const deadIntroIds = new Set(Object.keys(nextWorldState.deadNpcs))
      const introText = applyIntroVariants(openingOf(nextEncounter, nextWorldState) ?? "", nextVariants?.intro)
      const passage = isTransition && !returning ? cleanStory(authoredStory(introText, nextScene, deadIntroIds), { ...nextScene, staged: floor?.cast.filter((c) => !deadIntroIds.has(c.id)) }, { step: "intro" }) : []
      const ride = isTransition ? stowawayBeats(nextEncounter, riding, opening, turn.characters as TurnCharacter[]) : []
      const intro = [...(rescuing ? rescueIntro(passage, rescued.filter((hero, i) => hero !== settled[i])) : passage), ...ride, ...(isTransition && !returning ? recallBeats(nextEncounter.recalls, opening, nextWorldState) : [])]
      // The loot due as the party moves on, the first time: what the encounter left gives on leaving it, and what the
      // one entered gives on entering it (../sheet/loot). Each item goes to a hero by a plain rule, told as a fact
      // after the round for the one left and after the intro for the one entered.
      const due = isTransition
        ? lootDue({
            from: artifacts.encounters[turn.encounterId] ?? { id: turn.encounterId },
            to: nextEncounter,
            turns: [...allTurns.filter((row) => row._id !== turnId), { encounterId: turn.encounterId, order: currentTurnOrder }],
          })
        : undefined
      // The story ends at its last encounter, or when every hero is dead: no one is left to take a turn.
      const heroes = roundEnded.filter((character) => character.type === "pc")
      const isFinalEncounter = isLocalWikiFinalEncounter(artifacts, nextEncounter.id) || (heroes.length > 0 && heroes.every(isDead))
      if (adventure.difficulty === "honour" && !adventure.honour?.failed && isPartyWiped(opening)) {
        const failedHonour = recordHonourWipe(adventure.difficulty, adventure.honour, { encounterId: turn.encounterId, turnOrder: currentTurnOrder })
        if (failedHonour) {
          await ports.store.patchAdventure({ adventureId: adventure._id, patch: { honour: failedHonour, updatedAt: Date.now() } })
        }
      }
      // A milestone raises the level due to each hero (../sheet/milestone): an encounter's `level`, the first time the
      // party comes to it, and the adventure's end, to the level the adventure that follows is played at. An AI
      // companion takes it at once, and a player chooses theirs on the level-up screen.
      const following = isFinalEncounter && artifacts.manifest.nextAdventureId ? await ports.content.loadWikiRuntime(settingId, artifacts.manifest.nextAdventureId).catch(() => undefined) : undefined
      const levelAfter = Math.max(following?.artifacts.manifest.level ?? 1, isTransition && !returning ? (nextEncounter.level ?? 1) : 1)
      const companions: TurnCharacter[] = []
      const levelled = opening.map((character) => {
        if (character.type !== "pc" || !character.sheet || isDead(character) || character.sheet.level >= levelAfter) return character
        // A level still owed from before is kept, never lowered.
        const raised = raisedTo(character, Math.max(levelAfter, character.levelDue ?? 1))
        if (raised.sheet && raised.sheet.level > character.sheet.level) companions.push(raised)
        return raised
      })
      const leaving = giveLoot(levelled, due?.leaving ?? [], paid.partyPack, nextWorldState)
      const entering = giveLoot(leaving.characters, due?.entering ?? [], leaving.partyPack, nextWorldState)
      const nextPartyPack =
        fork?.partyPackPays && isTransition && nextEncounter.id === fork.next
          ? { ...entering.partyPack, copper: Math.max(0, (entering.partyPack.copper ?? 0) - fork.price) }
          : entering.partyPack
      // One who hid in the scene before is still hidden on the same set. Whoever the new encounter brings notices them
      // as it opens, where its Passive Perception meets their Stealth total (../sheet/hiding), told after the intro.
      const arrived = isTransition ? noticedOnArrival(entering.characters, nextEncounter.lighting, floor) : { characters: entering.characters, noticed: [] }
      let characters = arrived.characters
      const noticed = arrived.noticed.flatMap((seen) => noticeBeats({ step: "intro", character: seen.by }, seen, characters))
      // Passive Perception scan for hidden secrets and traps when entering an encounter (honoring ambient lighting).
      const scanned = isTransition
        ? passiveScan({
            encounterId: nextEncounter.id,
            encounter: nextEncounter,
            characters: characters as unknown as HazardCharacter[],
            state: adventure.hazards,
            lighting: nextEncounter.lighting,
          })
        : undefined
      if (scanned?.worldEffects.setFlags) {
        nextWorldState = applyWorldEffects(nextWorldState, scanned.worldEffects)
      }
      const scannedLootBeats: StoryBeat[] = []
      for (const award of scanned?.lootAwards ?? []) {
        const granted = awardHazardLoot({
          loot: [award.entry],
          recipientId: award.recipientId,
          characters: characters as unknown as HazardCharacter[],
          by: { step: "intro", character: award.recipientId },
        })
        characters = granted.characters as unknown as TurnCharacter[]
        scannedLootBeats.push(...granted.beats)
      }
      const baseHazards = turned?.hazards ?? settledHazards
      const nextHazards =
        scanned && (scanned.foundSecrets.length > 0 || scanned.detectedTraps.length > 0 || baseHazards) ? scanned.state : baseHazards
      const deltaSeconds = nextClock.seconds - prevSeconds
      const timedEffects = expireTimedSpellEffects(characters, nextClock.seconds)
      characters = timedEffects.characters
      const inspirationBeats: StoryBeat[] = []
      if ("awardInspiration" in llmResult && llmResult.awardInspiration) {
        const awarded = awardRoleplayInspiration({
          characters,
          encounterId: turn.encounterId,
          award: llmResult.awardInspiration,
          awardedInEncounter: nextWorldState.inspirationAwards,
        })
        if (awarded.granted) {
          characters = awarded.characters
          nextWorldState = { ...nextWorldState, inspirationAwards: awarded.awardedInEncounter }
          inspirationBeats.push({
            kind: "feature",
            by: { step: "round", character: awarded.recipientId },
            character: awarded.recipientId,
            name: "Heroic Inspiration",
            text: awarded.text,
          })
        }
      }
      nextWorldState = syncRecruitedCompanionVitals(nextWorldState, characters)
      const worldObjTick = lying.worldObjects ? advanceWorldObjectsTime(lying.worldObjects, deltaSeconds, nextClock.seconds) : undefined
      const nextWorldObjects = worldObjTick?.state
      const lootBeats = (step: "round" | "intro", { given, left }: { given: LootGiven[]; left: string[] }): StoryBeat[] => [
        ...given.map(({ character, name, text }): StoryBeat => ({ kind: "feature", by: { step, character }, character, name, text })),
        ...left.map((text): StoryBeat => ({ kind: "narration", by: { step }, text })),
      ]
      // A scene left on an NPC's question goes straight to the player's answer, but for what a hero's own look found.
      const roundEnd = transition.kind === "continue" && waitsOnAnswer(turn.story) ? told.filter((b) => quietly && b.kind === "action" && b.private) : told
      const story = [
        // In a judged scene the next one's opening is the game's to tell, so a line of it the game master told early goes.
        ...(verdict ? withoutSaidAgain(roundEnd, passage) : roundEnd),
        ...paid.beats,
        ...(moved?.beats ?? []),
        ...slainBeats(verdict?.slain ?? [], turn.characters, !heroes.every(isDead)),
        ...(verdict?.told ?? []).map((text): StoryBeat => ({ kind: "narration", by: { step: "round" }, text })),
        ...partedBeats(parted, turn.characters),
        ...(fork && (fork.next === CROSSING || isTransition) ? fork.beats : []),
        ...(turned ? roundBeats(turned, storyNames(turn.characters)) : []),
        ...lootBeats("round", leaving),
        ...inspirationBeats,
        ...approvalBeats,
        ...gathered,
        ...recoveredBeats,
        ...rested,
        ...intro,
        ...lootBeats("intro", entering),
        ...noticed,
        ...(scanned?.beats ?? []),
        ...scannedLootBeats,
      ]
      const nextMode = isTransition ? (nextEncounter.mode ?? modeOf({ characters })) : nextModeContinuing(turn, characters)
      // Track watchhouse/jail arrest origin dynamically so bail or breakout returns to the right Act/encounter.
      let nextCrime = adventure.crime
      if (isTransition && isJailEncounter(nextEncounter) && !isJailEncounter(currentEncounter)) {
        nextCrime = jailed(adventure.crime, turn.encounterId, currentEncounter.releaseTo)
      } else if (isTransition && isJailEncounter(currentEncounter) && !isJailEncounter(nextEncounter) && adventure.crime) {
        const normalized = normalizeCrimeState(adventure.crime)
        delete normalized.returnEncounterId
        normalized.incidents = normalized.incidents.map((inc) => (inc.status === "jailed" ? { ...inc, status: "escaped" as const } : inc))
        nextCrime = normalized
      }
      const nextLegalTransitions = nextEncounter.transitions.filter((t) => evaluateCondition(nextWorldState, t.requires))
      const jailReturnTo =
        isJailEncounter(nextEncounter) && nextCrime?.returnEncounterId && nextCrime.returnEncounterId !== nextEncounter.id && artifacts.encounters[nextCrime.returnEncounterId]
          ? nextCrime.returnEncounterId
          : undefined
      const effectiveNextTransitions =
        jailReturnTo && !nextLegalTransitions.some((t) => t.toEncounterId === jailReturnTo)
          ? [
              ...nextLegalTransitions,
              {
                fromEncounterId: nextEncounter.id,
                toEncounterId: jailReturnTo,
                condition: "",
                sourceText: `crime-return:${jailReturnTo}`,
                publishResolved: true,
              },
            ]
          : nextLegalTransitions
      const effectiveNextHotspots = jailReturnTo
        ? nextEncounter.hotspots?.map((h) => (h.kind === "exit" && !h.hidden && !h.requires ? { ...h, to: jailReturnTo } : h))
        : nextEncounter.hotspots
      const revealedSpots = revealedHotspotIds(nextEncounter.id, nextEncounter, nextHazards)
      const nextHotspots = activeHotspots(effectiveNextHotspots, effectiveNextTransitions, nextWorldState, revealedSpots)
      const commitResult = await ports.store.commitWikiTurnAdvance({
        adventureId: turnData.adventureId,
        expectedCurrentTurnId: turnId,
        expectedCurrentEncounterId: turn.encounterId,
        expectedContentHash: contentRef.contentHash,
        currentContentVersion: contentRef.contentVersion,
        currentVersionId: contentRef.versionId,
        nextEncounterId: nextEncounter.id,
        title: nextEncounter.title,
        story,
        characters,
        order: currentTurnOrder + 1,
        mode: nextMode,
        ...(nextHotspots.length ? { hotspots: nextHotspots } : {}),
        ...(nextFocus ? { focus: nextFocus } : {}),
        ...(nextSceneFacts.length ? { sceneFacts: nextSceneFacts } : {}),
        ...(drift ? { drift } : {}),
        ...(nextJudged ? { judged: nextJudged } : {}),
        adventurePatch,
        transition: adventurePatch.transition,
        generatedBy: { promptVersion: `wiki-${definition.promptSlug}-advance-v1`, contextHash: contentRef.contentHash },
        isFinalEncounter,
        knowledge,
        ...(isTransition && packet.session.partyNaming && llmResult.chosenPartyName
          ? { partyName: llmResult.chosenPartyName }
          : {}),
        ...(!isWorldStateEmpty(nextWorldState) ? { worldState: nextWorldState } : {}),
        ...(!isPartyPackEmpty(nextPartyPack) || adventure.partyPack ? { partyPack: nextPartyPack } : {}),
        ...(nextHazards ? { hazards: nextHazards } : {}),
        ...(nextCrime ? { crime: nextCrime } : {}),
        clock: nextClock,
        ...(nextWorldObjects ? { worldObjects: nextWorldObjects } : {}),
      })
      // A hero is kept as they stand, for the adventures to come: one the AI took a level for, and every living hero whose
      // magic items, pack gear, or purse changed during the adventure, so what they gained, bought, drank or spent goes on
      // with them without saving untouched starting sheets.
      const firstCast = (allTurns[0]?.characters ?? turn.characters) as TurnCharacter[]
      const changedGear = (id: string, currentCopper: number | undefined) => {
        const start = firstCast.find((each) => each.id === id)?.sheet
        if (currentCopper !== start?.copper) return true
        const startItems = JSON.stringify(start?.items ?? [])
        const startPack = JSON.stringify(start?.pack ?? [])
        return [...allTurns.map((row) => row.characters), turn.characters, characters].some((cast) =>
          (cast as TurnCharacter[]).some(
            (each) => each.id === id && (JSON.stringify(each.sheet?.items ?? []) !== startItems || JSON.stringify(each.sheet?.pack ?? []) !== startPack)
          )
        )
      }
      for (const hero of characters)
        if (hero.type === "pc" && hero.sheet && !isDead(hero) && (companions.some((companion) => companion.id === hero.id) || changedGear(hero.id, hero.sheet.copper)))
          await ports.store.keepHero({ adventureId: turnData.adventureId, characterId: hero.id, sheet: hero.sheet })
      ports.narration.afterTurn(commitResult.turnId)
      return {
        status: "turn_advanced",
        turn: {
          ...turn,
          encounterId: nextEncounter.id,
          title: nextEncounter.title,
          story,
          characters,
          mode: nextMode,
          ...(nextHotspots.length ? { hotspots: nextHotspots } : {}),
          focus: nextFocus,
          ...(nextSceneFacts.length ? { sceneFacts: nextSceneFacts } : {}),
          drift,
          judged: nextJudged,
          isFinalEncounter,
        },
      }
    }

    // 2. Load the plan from S3
    console.log("[advanceTurn] settingId:", settingId, "adventurePlanId:", adventurePlanId)
    const plan = (await ports.content.loadLegacyPlan(settingId, adventurePlanId)) as AdventurePlan
    if (!plan || !plan.id || !plan.sections || !plan.title) {
      throw new Error("Adventure plan is missing required fields")
    }

    // 2.5. Fetch recent turn history for better context
    const allTurns = await ports.store.getTurns({ adventureId: turnData.adventureId })
    const currentTurnOrder = turnData.order || 1

    const { completedEncounterTurnCount, encounterTurnDisplay, currentEncounterTurnNumber } = getEncounterTurnStatus(allTurns, turn.encounterId, currentTurnOrder)

    console.log("[advanceTurn] Providing last 5 turns as context for LLM to analyze:", {
      encounterId: turn.encounterId,
      currentTurnOrder,
      completedEncounterTurnCount,
      encounterTurnDisplay,
      currentEncounterTurnNumber,
    })

    // Get the last 5 turns from any encounter for broader context
    const recentTurns = getRecentTurnsForContext(allTurns, currentTurnOrder, turnData.adventureId.toString())

    console.log("[advanceTurn] Current turn order:", currentTurnOrder)
    console.log("[advanceTurn] Recent turns for context:", recentTurns.length)
    if (recentTurns.length > 0) {
      console.log(
        "[advanceTurn] Recent turn narratives:",
        recentTurns.map((item) => ({
          order: item.order,
          encounterId: item.encounterId,
          beats: item.turn.story.length,
        }))
      )
    }

    // 3. Find current encounter
    const currentEncounter = findEncounterInPlan(plan, turn.encounterId)
    if (!currentEncounter) throw new Error("Current encounter not found in plan")

    const encounterIntro = currentEncounter.intro ?? ""
    const encounterInstructions = currentEncounter.instructions ?? ""
    const narrativeContext = turnScript(turn)

    console.log("[advanceTurn] Encounter intro:", JSON.stringify(encounterIntro, null, 2))
    console.log("[advanceTurn] Encounter instructions:", JSON.stringify(encounterInstructions, null, 2))

    // Extract the player's most recent action from the narrative
    const mostRecentNarrativeBlock = storyText(lastStep(turn.story), storyNames(turn.characters))

    const rollInfo = buildRollInfo(turn)

    // Identify player characters
    const playerCharacters = (turn.characters as TurnCharacter[]).filter((c) => c.type === "pc")
    const playerCharacterNames = playerCharacters.map((c) => c.name).join(", ")

    // 4. Ask LLM if encounter is resolved
    const transitionsText = buildTransitionsText(currentEncounter)

    console.log("[advanceTurn] Current encounter transitions:", JSON.stringify(currentEncounter.transitions, null, 2))
    console.log("[advanceTurn] Transitions text for LLM:", JSON.stringify(transitionsText, null, 2))
    console.log("[advanceTurn] Most recent narrative block:", JSON.stringify(mostRecentNarrativeBlock, null, 2))
    console.log("[advanceTurn] Roll info:", JSON.stringify(rollInfo, null, 2))

    const { sectionContext, sceneContext } = getSectionAndSceneContext(plan, turn.encounterId)
    const adventureOverview = plan.overview ? `Adventure Overview: ${plan.overview}` : ""

    // Build recent turn history context with encounter information
    const recentTurnHistory = buildRecentTurnHistory(recentTurns)

    // --- DETAILED LOGGING FOR LLM PROMPT INPUTS ---
    console.log("\n[advanceTurn] --- LLM PROMPT INPUTS ---")
    console.log("--- END LLM PROMPT INPUTS ---\n")
    // --- END DETAILED LOGGING ---

    const legacyScene = await sceneFor(ports, turn)
    const prompt = buildEncounterProgressionPrompt({
      adventureOverview,
      sectionContext,
      sceneContext,
      currentEncounterTitle: currentEncounter.title,
      currentEncounterId: currentEncounter.id,
      encounterIntro,
      encounterInstructions,
      recentTurnHistory,
      narrativeContext,
      mostRecentNarrativeBlock,
      rollInfo,
      transitionsText,
      encounterTurnDisplay,
      currentEncounterTurnNumber,
      playerCharacterNames,
      spatialContext,
      storyRules: storyRules(legacyScene),
    })

    console.log(`[advanceTurn:${requestId}] Making LLM call for encounter progression`)
    const llmResult = (await generateObject({ prompt, schema: encounterProgressionSchema })).object

    // Log the LLM's raw response with request ID
    console.log(`[advanceTurn:${requestId}] LLM result:`, JSON.stringify(llmResult, null, 2))
    const told = tellRound(
      cleanStoryMetered(llmResult.beats, legacyScene, { step: "round" }, ports.meter),
      playerCharacters.map((c) => c.name)
    )

    // Log what the LLM decided about encounter progression
    console.log("[advanceTurn] Next encounterId:", llmResult.nextEncounterId)
    console.log("[advanceTurn] Current encounterId:", turn.encounterId)
    console.log("[advanceTurn] Will transition?", llmResult.nextEncounterId !== turn.encounterId)

    // 6. Build the new turn object
    const buildResult = buildNextTurnFromProgression({
      turn,
      plan,
      allTurns,
      adventureId: turnData.adventureId.toString(),
      currentEncounterTitle: currentEncounter.title,
      llmResult: { nextEncounterId: llmResult.nextEncounterId, story: told },
    })
    shouldProcessNpcTurns = buildResult.shouldProcessNpcTurns

    if (buildResult.status === "adventure_complete") {
      await markAdventureCompleteWithoutNextEncounter(turnData.adventureId)
      return { status: "adventure_complete" }
    }

    const newTurn = buildResult.turn
    const isFinalEncounter = isFinalEncounterById(plan, newTurn.encounterId)
    const newTurnId = await persistTurnAndFinalizeAdventure({
      requestId,
      adventureId: turnData.adventureId,
      currentOrder: turnData.order || 0,
      newTurn,
      isFinalEncounter,
      shouldProcessNpcTurns,
    })
    ports.narration.afterTurn(newTurnId)

    // 8. Return the new turn/adventure state
    console.log(`[advanceTurn:${requestId}] Function completed successfully`)
    return { status: "turn_advanced", turn: newTurn }
  }
  return { advanceTurn }
}
