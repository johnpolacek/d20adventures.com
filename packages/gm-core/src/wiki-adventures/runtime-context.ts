import { buildRecentTurnHistory, buildRollInfo, getEncounterTurnStatus, getRecentTurnsForContext } from "../services/advance-turn-prompt-service"
import { isHidden } from "../sheet/conditions"
import { authoredText, withArrivals } from "../story/authored"
import type { StoryBeat } from "../story/beats"
import type { StoryScene } from "../story/clean"
import { activeCrimeIncidents, type CrimeRuntimeState, isJailEncounter } from "../story/crime-state"
import { type KnownFact, ledgerNote } from "../story/knowledge"
import { companionApprovalPromptNote, npcGoalsPromptNote } from "../story/companions"
import { gmFlagsOf } from "../story/judged"
import { heroIdentityPromptNote, tagOptionsPromptNote } from "../story/identity-tags"
import { castLimitsNote } from "../story/limits"
import { namesHeard, namesNote } from "../story/names"
import { storyRules } from "../story/prompt"
import { lastStep, storyNames, storyText } from "../story/render"
import { sameSetPredicate, sceneFactsPromptNote, sceneStateNote, sceneTurnsOf } from "../story/scene-state"
import { modeOf } from "../sheet/encounter-mode"
import { focusNote, focusWays, heldWays } from "../sheet/focus"
import { turnScript } from "../story/turn"
import { partyNameNote, PARTY_NAME_LIMIT } from "../story/party-name"
import { activeVariants, applyIntroVariants, evaluateCondition, type WorldState, worldStateNote, worldStatePatchPromptNote } from "../story/world-state"
import type { Turn, TurnCharacter } from "../types/adventure"
import { CONTINUITY_RULE, KNOWLEDGE_RULE } from "../utils/narrative-utils"
import { openingOf } from "./active-encounter"
import type { ContentRef } from "./content-ref"
import { allHeroesDown, allowsNonRescueWhenDown, gmNotesWithRules, pendingRescue } from "./player-safety"
import type { RuntimeArtifacts, RuntimeEncounter, RuntimeEntityRecord, RuntimeTransition } from "./types"

export type RuntimeTurnRow = {
  encounterId: string
  story: StoryBeat[]
  order?: number
  characters?: TurnCharacter[]
}

export type RuntimeSessionSnapshot = {
  adventureInstanceId: string
  currentTurnOrder: number
  currentEncounterTurnNumber?: number
  narrativeSummary?: string
  currentTurn: Turn
  allTurns: RuntimeTurnRow[]
  activeCharacterId?: string
  // What each character knows: see story/knowledge.ts.
  knowledge?: KnownFact[]
  // Engine-owned deterministic world state: dead NPCs, flags, factions, attitudes.
  partyName?: string
  worldState?: WorldState
  // Paragraphs that show created heroes in the start encounter's intro, by hero id.
  arrivals?: Record<string, string>
  // Currently open story threads carried across rounds so the GM can settle them by id instead of duplicating.
  openThreads?: Array<{ id: string; title?: string; text?: string }>
  // Engine-tracked crime/watchhouse state (provides dynamic returnEncounterId when jailed).
  crime?: CrimeRuntimeState
}

export type LlmGameplayContextPacket = {
  contentRef: {
    source: ContentRef["source"] | "resolvedPublished"
    settingId: string
    adventureId: string
    planId: string
    contentVersion: string
    contentHash: string
    currentEncounterId: string
  }
  adventure: {
    title: string
    summary?: string
    startEncounterId: string
  }
  currentEncounter: Pick<RuntimeEncounter, "id" | "title" | "objective" | "summary" | "sections" | "locationId" | "npcRefs" | "image" | "assetIds"> & {
    intro: string
    gmNotes?: string
    checks?: string
    transitions: RuntimeTransition[]
    imageRefs: string[]
  }
  linkedContext: {
    locations: RuntimeEntityRecord[]
    npcProfiles: RuntimeEntityRecord[]
    characterProfiles: RuntimeEntityRecord[]
    items: RuntimeEntityRecord[]
    factions: RuntimeEntityRecord[]
    assets: RuntimeEntityRecord[]
  }
  characters: {
    live: TurnCharacter[]
    baselines: Array<{ id: string; type: "pc" | "npc"; name: string; sheetPath: string }>
    activeCharacterId?: string
  }
  session: {
    adventureInstanceId: string
    currentTurnOrder: number
    currentEncounterTurnNumber: number
    recentTurnHistory: string
    narrativeSummary?: string
    // Everything in the current turn so far, in order: the GM's framing, each reply, roll and NPC turn.
    currentRound?: string
    // Every fact with its id and who knows it.
    ledger?: string
    // Encounter-scoped publicly settled acts, weapons/objects in hand, and escalations (../story/scene-state).
    sceneState?: string
    // Engine-owned world state facts (dead NPCs, settled flags, factions, attitudes).
    worldState?: string
    // Only an authored naming scene can supply a name, and only until the players set or clear it.
    partyNaming?: boolean
    // Round-end structured world-state mutation contract when the encounter declares settableFlags/factionEffects.
    worldStateContract?: string
    // Structured hero identity tags (species, class, subclass, background, origin/goals) for reactivity.
    heroIdentity?: string
    // Authored class/species/background-gated options filtered strictly to present eligible heroes.
    tagOptions?: string
    // When the heroes start as strangers: whose names who here has not heard.
    names?: string
    // The absolute rules in the behavior of the NPCs still in the scene, such as one who says nothing.
    cast?: string
    // How long the scene has run against its round budget, when it has a way out.
    pace?: string
    // The focus moment drawing the whole party in, when there is one (../sheet/focus).
    focus?: string
    // Currently open story threads with their exact ids, so resolvedThreadIds can close them.
    openThreads?: string
    mostRecentAction?: string
    rollInfo: string
  }
  graph: {
    legalTransitions: RuntimeTransition[]
    // Ways out that wait for the whole party to be pulled in. The GM is not offered them, and may start the gathering.
    heldTransitions?: RuntimeTransition[]
    // Each transition target's intro, which players read straight after the GM's narrative on that transition.
    nextEncounterIntros: Record<string, string>
    // The rescue the core takes as this round ends unless the GM transitions (./player-safety `pendingRescue`), with the
    // intro players read straight after the GM's narrative. When `forced` is true, no non-rescue transition is legal.
    rescue?: { transition: RuntimeTransition; intro: string; forced?: true }
    currentEncounterLinks: RuntimeEncounter["typedLinks"]
  }
  outputContract: {
    allowedNextEncounterIds: string[]
    responseShape: "nextEncounterId+beats+adventurePatch"
    playerCharacterNames: string[]
  }
  /** Where everyone stands, from the content port's spatialContext; absent when the encounter has no floor plan. */
  spatialContext?: string
}

export function assembleGameplayContextPacket(args: {
  artifacts: RuntimeArtifacts
  contentRef: Exclude<ContentRef, { source: "latest" }>
  session: RuntimeSessionSnapshot
  spatialContext?: string
  /** The scene is judged (../services/scene-judge-service): the game picks its way out and sets the flags it lists. */
  judging?: boolean
}): LlmGameplayContextPacket {
  const currentEncounter = args.artifacts.encounters[args.session.currentTurn.encounterId]
  if (!currentEncounter) throw new Error(`Current encounter ${args.session.currentTurn.encounterId} missing from runtime artifacts`)

  const recentTurns = getRecentTurnsForContext(args.session.allTurns, args.session.currentTurnOrder, args.session.adventureInstanceId)
  const turnStatus = getEncounterTurnStatus(args.session.allTurns, currentEncounter.id, args.session.currentTurnOrder)
  const liveCharacters = args.session.currentTurn.characters
  // The rescue transition is the core's to take, on health. The model is never offered it.
  // A hero is down and the rescue waits: the GM is told what its intro tells, so the round's end does not tell it first.
  // Wollandora drove the Owlbear off in the round's last words, on a stage she was not on, and then again in the intro.
  const rescueEncounterId = args.artifacts.manifest.rescue?.encounterId
  const rescue = pendingRescue({
    artifacts: args.artifacts,
    encounterId: currentEncounter.id,
    characters: liveCharacters,
    playedEncounterIds: args.session.allTurns.map((row) => row.encounterId),
  })
  const downParty = Boolean(rescue && allHeroesDown(liveCharacters))
  // Any transition whose `requires` predicate is unmet by the current world state is omitted deterministically.
  // When every hero is down and a rescue waits, transitions that cannot carry the rescue (or any transition during
  // combat / with an active foe) are omitted so the GM cannot route an unconscious party past the rescue.
  const rawOpenTransitions = args.artifacts.graph.encounterTransitions.filter(
    (transition) =>
      transition.fromEncounterId === currentEncounter.id &&
      transition.publishResolved &&
      transition.toEncounterId !== rescueEncounterId &&
      evaluateCondition(args.session.worldState, transition.requires) &&
      (!downParty ||
        allowsNonRescueWhenDown({
          artifacts: args.artifacts,
          rescueEncounterId: rescue!.toEncounterId,
          targetEncounterId: transition.toEncounterId,
          turn: { mode: args.session.currentTurn.mode, characters: liveCharacters },
        }))
  )
  // In a watchhouse/jail encounter, expose the recorded arrest location (`crime.returnEncounterId`) as a legal return
  // destination so Act 2/3 arrests return to their own timeline instead of looping back to an Act 1 default.
  const jailReturnId =
    isJailEncounter(currentEncounter) &&
    args.session.crime?.returnEncounterId &&
    args.session.crime.returnEncounterId !== currentEncounter.id &&
    args.artifacts.encounters[args.session.crime.returnEncounterId]
      ? args.session.crime.returnEncounterId
      : undefined
  const jailReturnEncounter = jailReturnId ? args.artifacts.encounters[jailReturnId] : undefined
  const openTransitions: RuntimeTransition[] =
    jailReturnId && jailReturnEncounter && !rawOpenTransitions.some((t) => t.toEncounterId === jailReturnId)
      ? [
          {
            fromEncounterId: currentEncounter.id,
            toEncounterId: jailReturnId,
            label: `Return to ${jailReturnEncounter.title}`,
            condition: `When the party pays bail, talks or bribes the watch into releasing them, or unlocks the cell door and slips out cleanly, return to ${jailReturnEncounter.title} (${jailReturnId}) where they were arrested.`,
            sourceText: `crime-return:${jailReturnId}`,
            publishResolved: true,
          },
          ...rawOpenTransitions,
        ]
      : rawOpenTransitions
  const rescueForced = downParty && openTransitions.length === 0
  // A way out waits while a focus moment is still drawing the party in, and one marked `focus` waits for the whole
  // party to be pulled in (../sheet/focus). The GM is told of each, and not offered it.
  const held = heldWays(focusWays(openTransitions, currentEncounter), args.session.currentTurn.focus, args.session.currentTurn.characters)
  const legalTransitions = openTransitions.filter((transition) => !held.has(transition.toEncounterId))
  const heldTransitions = openTransitions.filter((transition) => held.has(transition.toEncounterId))
  // The way out the GM may take on their own judgment. A fight, a hero down or a crime not yet answered for plays out first.
  const gmCall =
    !rescue && modeOf(args.session.currentTurn) === "exploration" && !activeCrimeIncidents(args.session.crime, currentEncounter.id).length
      ? legalTransitions.find((transition) => transition.gmCall)
      : undefined
  const matchedVariants = activeVariants(args.session.worldState, currentEncounter.variants)
  const baseGmNotes = gmNotesWithRules(args.artifacts.manifest, currentEncounter.sections.gmNotes, args.session.currentTurn.characters)
  const jailReturnNote =
    jailReturnId && jailReturnEncounter
      ? `WATCHHOUSE RETURN: The watch lets this party out at '${jailReturnId}' (${jailReturnEncounter.title}). When they pay bail, talk or bribe their way free, or unlock the cell door and slip out, transition to '${jailReturnId}' rather than jumping back to an earlier act.`
      : ""
  const effectiveGmNotes =
    matchedVariants.gmNotes.length || jailReturnNote
      ? [baseGmNotes, ...matchedVariants.gmNotes, jailReturnNote].filter(Boolean).join("\n\n")
      : baseGmNotes
  // Names of everyone met so far, so a fact known to someone from an earlier scene names them.
  const names = storyNames([...args.session.allTurns.flatMap((t) => t.characters ?? []), ...liveCharacters])
  // Someone an active variant leaves out is not in the scene, so the GM is not told of them as if they were.
  const npcRefs = currentEncounter.npcRefs.filter((ref) => !matchedVariants.skipNpcs.has(ref.id))
  const npcIds = new Set(npcRefs.map((ref) => ref.id))
  const liveIds = new Set(liveCharacters.map((character) => character.id))
  const npcNames = Object.fromEntries(Object.values(args.artifacts.characterSheets.npcs).map((entry) => [entry.sheet.id, entry.sheet.name]))

  return {
    contentRef: {
      source: args.contentRef.source === "published" ? "resolvedPublished" : args.contentRef.source,
      settingId: args.artifacts.manifest.settingId,
      adventureId: args.artifacts.manifest.adventureId,
      planId: args.artifacts.manifest.planId,
      contentVersion: args.artifacts.manifest.contentVersion,
      contentHash: args.artifacts.manifest.contentHash,
      currentEncounterId: currentEncounter.id,
    },
    adventure: {
      title: args.artifacts.manifest.title,
      summary: args.artifacts.manifest.summary ?? args.artifacts.manifest.teaser,
      startEncounterId: args.artifacts.manifest.startEncounterId,
    },
    currentEncounter: {
      id: currentEncounter.id,
      title: currentEncounter.title,
      ...(currentEncounter.objective ? { objective: currentEncounter.objective } : {}),
      summary: currentEncounter.summary,
      sections: currentEncounter.sections,
      intro: authoredText(
        applyIntroVariants(
          withArrivals(openingOf(currentEncounter, args.session.worldState) ?? currentEncounter.sections.body ?? "", currentEncounter.id === args.artifacts.manifest.startEncounterId ? args.session.arrivals : undefined),
          matchedVariants.intro
        ),
        names
      ),
      gmNotes: effectiveGmNotes,
      checks: currentEncounter.sections.checks,
      locationId: currentEncounter.locationId,
      npcRefs,
      image: currentEncounter.image,
      imageRefs: [currentEncounter.image, ...currentEncounter.assetIds].filter((value): value is string => Boolean(value)),
      assetIds: currentEncounter.assetIds,
      transitions: legalTransitions,
    },
    linkedContext: {
      locations: currentEncounter.locationId ? [args.artifacts.entities.locations[currentEncounter.locationId]].filter(Boolean) : [],
      npcProfiles: [...npcIds].map((id) => args.artifacts.entities.npcProfiles[id]).filter(Boolean),
      characterProfiles: [...liveIds].map((id) => args.artifacts.entities.premadeCharacterProfiles[id]).filter(Boolean),
      items: linkedRecords(args.artifacts.entities.items, currentEncounter),
      factions: linkedRecords(args.artifacts.entities.factions, currentEncounter),
      assets: linkedRecords(args.artifacts.entities.assets, currentEncounter),
    },
    characters: {
      live: liveCharacters,
      baselines: [
        ...Object.values(args.artifacts.characterSheets.premadeCharacters)
          .filter((entry) => liveIds.has(entry.sheet.id))
          .map((entry) => ({ id: entry.sheet.id, type: "pc" as const, name: entry.sheet.name, sheetPath: entry.sheetPath })),
        ...Object.values(args.artifacts.characterSheets.npcs)
          .filter((entry) => npcIds.has(entry.sheet.id) || liveIds.has(entry.sheet.id))
          .map((entry) => ({ id: entry.sheet.id, type: "npc" as const, name: entry.sheet.name, sheetPath: entry.sheetPath })),
      ],
      activeCharacterId: args.session.activeCharacterId,
    },
    session: {
      adventureInstanceId: args.session.adventureInstanceId,
      currentTurnOrder: args.session.currentTurnOrder,
      currentEncounterTurnNumber: args.session.currentEncounterTurnNumber ?? turnStatus.currentEncounterTurnNumber,
      recentTurnHistory: buildRecentTurnHistory(recentTurns),
      narrativeSummary: args.session.narrativeSummary,
      currentRound: turnScript(args.session.currentTurn),
      ledger: ledgerNote(args.session.knowledge, names, true),
      sceneState: sceneStateNote({
        sceneTurns: sceneTurnsOf(
          args.session.allTurns,
          {
            encounterId: args.session.currentTurn.encounterId,
            story: args.session.currentTurn.story,
            order: args.session.currentTurnOrder,
          },
          sameSetPredicate(args.artifacts.encounters, args.session.currentTurn.encounterId)
        ),
        characters: liveCharacters,
        sceneFacts: args.session.currentTurn.sceneFacts,
        includeIds: true,
        includeFirstHit: false,
      }),
      ...(currentEncounter.partyNaming && args.session.partyName === undefined ? { partyNaming: true } : {}),
      worldState: [
        partyNameNote(args.session.partyName),
        worldStateNote(args.session.worldState, {
          npcNames,
          relevantNpcIds: Object.keys(npcNames),
          presentNpcIds: liveCharacters.filter((c) => c.type === "npc").map((c) => c.id),
          factions: args.artifacts.manifest.factions,
        }),
        companionApprovalPromptNote(args.session.worldState, npcNames),
        npcGoalsPromptNote(args.session.worldState),
      ]
        .filter(Boolean)
        .join("\n\n"),
      worldStateContract: worldStatePatchPromptNote({
        worldFlags: args.artifacts.manifest.worldFlags,
        settableFlags: gmFlagsOf(currentEncounter, !!args.judging),
        factions: args.artifacts.manifest.factions,
        factionEffects: currentEncounter.factionEffects,
        presentNpcs: liveCharacters.filter((c) => c.type === "npc").map((c) => ({ id: c.id, name: c.name })),
      }),
      heroIdentity: heroIdentityPromptNote(liveCharacters),
      tagOptions: tagOptionsPromptNote(currentEncounter.tagOptions, liveCharacters),
      names: args.artifacts.manifest.strangers ? namesNote(namesHeard(args.session.knowledge, args.session.currentTurn), liveCharacters) : "",
      cast: castLimitsNote(liveCharacters),
      focus: focusNote(args.session.currentTurn.focus, args.session.currentTurn.characters),
      openThreads: args.session.openThreads?.length
        ? `Open Story Threads (settle any resolved or superseded thread by putting its exact id in "resolvedThreadIds"; never re-add an already-open thread under the same or a duplicate id):\n${args.session.openThreads
            .map((t) => `- ${t.id}${t.title ? ` (${t.title})` : ""}${t.text ? `: ${t.text}` : ""}`)
            .join("\n")}`
        : "",
      pace: [
        roundNote(
          sceneRound(args.session.allTurns, currentEncounter.id, args.session.currentTurnOrder),
          firstHitRound(args.session.allTurns, args.session.currentTurn, args.session.currentTurnOrder)
        ),
        currentEncounter.roundClock
          ? sharedClockNote(
              sharedClockRound(args.session.allTurns, args.artifacts.encounters, currentEncounter.id, args.session.currentTurnOrder),
              currentEncounter.roundClock
            )
          : "",
        gmCall
          ? gmCallNote(gmCall)
          : openTransitions.length && currentEncounter.id !== "the-fortune-teller" && (!currentEncounter.roundClock || currentEncounter.roundBudget !== undefined)
          ? scenePace(args.session.allTurns, args.session.currentTurn, args.session.currentTurnOrder, currentEncounter.roundBudget ?? DEFAULT_ROUND_BUDGET, !!args.judging)
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
      mostRecentAction: storyText(lastStep(args.session.currentTurn.story), storyNames(args.session.currentTurn.characters)),
      rollInfo: buildRollInfo(args.session.currentTurn),
    },
    graph: {
      legalTransitions,
      heldTransitions,
      nextEncounterIntros: Object.fromEntries(
        legalTransitions.map((transition) => [transition.toEncounterId, authoredText(openingOf(args.artifacts.encounters[transition.toEncounterId], args.session.worldState) ?? "", names).trim()])
      ),
      ...(rescue
        ? {
            rescue: {
              transition: rescue,
              intro: authoredText(openingOf(args.artifacts.encounters[rescue.toEncounterId], args.session.worldState) ?? "", { ...npcNames, ...names }).trim(),
              ...(rescueForced ? { forced: true as const } : {}),
            },
          }
        : {}),
      currentEncounterLinks: currentEncounter.typedLinks,
    },
    outputContract: {
      allowedNextEncounterIds: [currentEncounter.id, ...legalTransitions.map((transition) => transition.toEncounterId)],
      responseShape: "nextEncounterId+beats+adventurePatch",
      playerCharacterNames: liveCharacters.filter((character) => character.type === "pc").map((character) => character.name),
    },
    spatialContext: args.spatialContext,
  }
}

// Rounds a scene should take when its frontmatter sets no `roundBudget`. The second Welcome to Kordavos run spent eight
// rounds in the wine cellar with nothing to say how long it had gone on.
export const DEFAULT_ROUND_BUDGET = 4

/** Rounds played in a row in the current encounter, the current one included. A return visit counts from 1. */
export function sceneRound(turns: RuntimeTurnRow[], encounterId: string, currentTurnOrder: number): number {
  const earlier = turns.filter((turn) => (turn.order ?? 0) < currentTurnOrder).sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
  const away = earlier.findIndex((turn) => turn.encounterId !== encounterId)
  return 1 + (away === -1 ? earlier.length : away)
}

/**
 * Total rounds played across every linked encounter sharing the current encounter's `roundClock.id`,
 * including the current round. Returns 0 when the current encounter has no `roundClock`.
 */
export function sharedClockRound(
  turns: RuntimeTurnRow[],
  encounters: Record<string, Pick<RuntimeEncounter, "roundClock">>,
  encounterId: string,
  currentTurnOrder: number
): number {
  const clockId = encounters[encounterId]?.roundClock?.id
  if (!clockId) return 0
  const earlier = turns.filter((turn) => (turn.order ?? 0) < currentTurnOrder && encounters[turn.encounterId]?.roundClock?.id === clockId)
  return 1 + earlier.length
}

/** Prompt line describing a shared multi-room round clock without forcing unrequested PC actions. */
export function sharedClockNote(spent: number, clock: NonNullable<RuntimeEncounter["roundClock"]>): string {
  const name = clock.label ? `${clock.label} (${clock.id})` : clock.id
  if (spent < clock.rounds - 1) {
    return `Shared Clock [${name}]: round ${spent} of ${clock.rounds} across these linked rooms (${clock.rounds - spent} rounds remaining).`
  }
  if (spent === clock.rounds - 1) {
    return `Shared Clock [${name}]: round ${spent} of ${clock.rounds} — one round remains before the clock runs out. Telegraph the nearing deadline clearly in the scene.`
  }
  return `Shared Clock [${name}]: round ${spent} of ${clock.rounds} — the clock has run out. Bring the external world event from the GM notes into the scene now, and let the players decide how to respond rather than teleporting or choosing for them.`
}

/**
 * The round-end GM's count of rounds in this scene. The notes time what happens by rounds (the song ends at the end of
 * the third round, the guard comes at the end of the next round), and the pace line counts hero turns, so without this
 * the GM cannot tell the third round from the fifth. Baseline probes on 2026-12-04 ran the cellar to round 5 every time.
 */
export function roundNote(round: number, firstHit?: number): string {
  const rounds = `Scene Round: this is round ${round} in this scene. Where the GM notes time an external world event by rounds here (a patrol arriving, a fuse burning down, a song ending), count by this and bring that world event into the scene when this round matches, without inventing a player's decision or retreat to force an exit.`
  if (firstHit === undefined) return rounds
  const when = firstHit === round ? "this round" : `in round ${firstHit}`
  return `${rounds}\nFirst Blow: the first attack to hit anyone in this scene landed ${when}. Where the notes say what happens once blows fall or the first blow lands, it has.`
}

/**
 * The round of this scene in which an attack first hit, by the game's own attack rolls, or undefined while none has.
 * The clan quarrel's watch comes at the end of the round the first blow lands: baseline probes on 2026-12-04 had it
 * come late in every run, though the round's attack rolls said a blow had landed.
 */
export function firstHitRound(turns: RuntimeTurnRow[], current: Pick<Turn, "encounterId" | "story">, currentTurnOrder: number): number | undefined {
  const earlier = turns.filter((turn) => (turn.order ?? 0) < currentTurnOrder).sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
  const away = earlier.findIndex((turn) => turn.encounterId !== current.encounterId)
  const scene = [...(away === -1 ? earlier : earlier.slice(0, away))].reverse().map((turn) => turn.story)
  const hit = [...scene, current.story].findIndex((story) => (story ?? []).some((beat) => beat.kind === "roll" && !!beat.attack && beat.success === true))
  return hit === -1 ? undefined : hit + 1
}

/** Heroes who took a turn of their own in a round: a reply or a roll of theirs is in its story, and more than a walk. */
export function heroTurns(story: readonly StoryBeat[], characters: readonly { id: string; type: string }[] = []): number {
  const heroes = new Set(characters.filter((c) => c.type === "pc").map((c) => c.id))
  return new Set(story.flatMap((b) => (b.kind !== "move" && (b.by.step === "reply" || b.by.step === "roll") && b.by.character && heroes.has(b.by.character) ? [b.by.character] : []))).size
}

/**
 * The scene's pace, counted in hero turns across the whole party. A round of three heroes is three turns, and the
 * budget is the scene's rounds times its heroes, so a party whose heroes act one at a time is paced as one that acts
 * in order. A lone hero is counted in rounds, as before.
 */
export function scenePace(turns: RuntimeTurnRow[], current: Pick<Turn, "encounterId" | "story" | "characters">, currentTurnOrder: number, roundBudget: number, judging = false): string {
  // Count living human PCs for hero-turn budgeting: in solo play with AI companions, AI heroes stay quiet
  // during exploration unless addressed. In an all-AI party, every living AI hero acts, so count them instead.
  const living = current.characters.filter((c) => c.type === "pc" && !c.dead)
  const party = current.characters.filter((c) => c.type === "pc" && !c.dead && c.controlledBy !== "ai").length || living.length
  if (party <= 1) return paceNote(sceneRound(turns, current.encounterId, currentTurnOrder), roundBudget, 1, judging)
  const earlier = turns.filter((turn) => (turn.order ?? 0) < currentTurnOrder).sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
  const away = earlier.findIndex((turn) => turn.encounterId !== current.encounterId)
  const scene = away === -1 ? earlier : earlier.slice(0, away)
  const spent = scene.reduce((sum, turn) => sum + heroTurns(turn.story, turn.characters ?? current.characters), heroTurns(current.story, current.characters))
  return paceNote(spent, roundBudget * party, party, judging)
}

/**
 * The round-end GM's word that when to leave is theirs to judge. No count of rounds decides it, and none is suggested:
 * the signs are in the play itself.
 */
export function gmCallNote(way: Pick<RuntimeTransition, "toEncounterId">): string {
  return `Your Call: '${way.toEncounterId}' starts with an outside event, so you may take it whenever you judge this scene has given what it has, its condition met or not. For this one way out, that goes before any rule below that says to stay until a condition is met or while a question waits. Judge as a good game master reads the table.
- Move on when the energy is dropping: the heroes repeat themselves, drift, wait or make small talk with nothing new in it, or they have seen what drew them here.
- Stay when something is alive: a hero has just started something and not had its answer, a talk is turning up something new, or a hero has not yet had a moment of their own here.
A question from an NPC who is only selling, performing or being polite does not hold the scene. If you move on, let the event cut in. Write no choice, step or word for a hero.`
}

/**
 * The round-end GM's pacing line. From the budget's last round it nudges the scene toward a listed way out, and two
 * rounds past it asks for the transition that fits best. It never forces one: the core takes whatever the GM decides.
 * With `party` above one it counts hero turns, and a round is `party` of them. In a judged scene the way out is the
 * game's to take, so the GM is only asked to bring one nearer.
 */
export function paceNote(spent: number, budget: number, party = 1, judging = false): string {
  const choice = "A way out that waits on a choice only the players can make stays theirs: have the scene press them to make it."
  const unit = party > 1 ? "hero turn" : "round"
  const rounds = party > 1 ? `, ${Math.round(budget / party)} rounds for ${party} heroes` : ""
  if (spent < budget) return `Scene Pace: ${unit} ${spent} of ${budget} budgeted for this scene${rounds}.`
  const past = spent - budget
  const count = past ? `${unit} ${spent}, ${past} past the ${budget} budgeted for this scene${rounds}` : `${unit} ${spent}, the last of ${budget} budgeted for this scene${rounds}`
  if (judging)
    return `Scene Pace: ${count}.${past < 2 * party ? "" : " It has run long."} Move the scene toward the nearest way out, so its condition can be met next round: an NPC acts on what they want, a deadline or interruption arrives, or an obstacle gives way. ${choice}`
  if (past < 2 * party)
    return `Scene Pace: ${count}. If a listed condition is met or nearly met, transition now. If not, move the scene toward the nearest listed way out so a condition can be met next round: an NPC acts on what they want, a deadline or interruption arrives, or an obstacle gives way. ${choice}`
  return `Scene Pace: ${count}. It has run long. If a listed transition's condition is already met, take it now; never invent a player's acceptance, refusal, or choice to force a transition. ${choice}`
}

function linkedRecords(records: Record<string, RuntimeEntityRecord>, encounter: RuntimeEncounter): RuntimeEntityRecord[] {
  const ids = new Set(encounter.typedLinks.map((link) => (records[link.id] ? link.id : "")).filter(Boolean))
  return [...ids].map((id) => records[id]).filter(Boolean)
}

/**
 * The round-end GM's rescue block. The core takes the rescue itself, so the GM keeps the current encounter and stops
 * where the rescue's intro begins.
 */
function rescueNote(rescue: NonNullable<LlmGameplayContextPacket["graph"]["rescue"]>, currentEncounterId: string): string {
  const move = rescue.forced
    ? `A hero is down. The game itself moves the story to '${rescue.transition.toEncounterId}' as this round ends. You do not take it: set nextEncounterId to '${currentEncounterId}' and the game does the rest.`
    : `A hero is down. If no listed transition condition is met, the game itself moves the story to '${rescue.transition.toEncounterId}' as this round ends. You do not take it: set nextEncounterId to '${currentEncounterId}' and the game does the rest.`
  return `The Rescue:
${move}
Its intro, which players then read straight after your narrative. It has not happened yet:
${rescue.intro}
Your beats then follow the lengths for transitioning, whatever the GM notes call for: carry the story to where that intro begins and stop.
Whatever you decide, any rescue the GM notes describe is that intro. Tell none of it: no one the intro brings arrives, speaks or acts in your telling, and nothing it does is done.`
}

/**
 * What a judged scene has settled about where the story goes, before the game master is asked: the way out taken, or
 * none. `held` is one that waits for the whole party first. `improvised` says how a solution nobody wrote took it.
 * `opens` is what the next scene opens on, as the world stands once the way is taken. `tells` is what the game tells
 * the players itself, straight after the game master's words.
 */
export type DecidedWay = { way?: string; held: boolean; improvised?: string; opens?: string; tells?: readonly string[] }

// The round end's word on where a judged scene goes, in place of the options a game master weighs elsewhere.
function decidedText({ graph, currentEncounter }: LlmGameplayContextPacket, { way: taken, held, improvised, opens, tells }: DecidedWay): string {
  const ways = [...graph.legalTransitions, ...(graph.heldTransitions ?? [])]
  const way = ways.find((each) => each.toEncounterId === taken)
  if (way && !held)
    return `Where the Story Goes, which the game has settled:
This scene is over, and the story goes on to '${way.toEncounterId}'. ${improvised ? `The heroes found a way of their own: ${improvised}` : `What took it there: ${way.condition}`}
Intro players read straight after your narrative. It has not happened yet:
${opens ?? graph.nextEncounterIntros[way.toEncounterId] ?? ""}`
  const waits = way ? `The way to '${way.toEncounterId}' is open, and the game takes it once the whole party has gathered for it. ` : ""
  return `Where the Story Goes, which the game has settled:
This scene goes on in '${currentEncounter.id}' for another round. ${waits}The game itself takes a way out once what it waits on has happened. ${ways.length ? `None has yet:
${ways
  .filter((each) => each !== way)
  .map((each) => `- '${each.toEncounterId}': ${each.condition}`)
  .join("\n")}
Tell none of these as done, and close none of them off.` : ""}${
    tells?.length
      ? `\nStraight after your words the game tells the players this, word for word: "${tells.join(" ")}"\nIt has not happened yet as you write. Do not tell it, hint at it or go past it, in any words, and have nobody it speaks of arrive, move, act or speak. Tell only what comes before it, in a sentence or two.`
      : ""
  }`
}

// With `quiet`, the round ends on a question waiting for a player's answer, and nothing it would tell is shown (see
// ../orchestration/advance-turn). The GM then only decides the way on and records what was learned and a line of
// summary: a few dozen words where a told round end writes several hundred, so it is about a third of the wait.
export function buildWikiEncounterProgressionPrompt(packet: LlmGameplayContextPacket, scene?: StoryScene, { quiet = false, purses, decided }: { quiet?: boolean; purses?: string; decided?: DecidedWay } = {}): string {
  const transitionText = packet.graph.legalTransitions.length
    ? packet.graph.legalTransitions
        .map((transition, index) => {
          const intro = packet.graph.nextEncounterIntros[transition.toEncounterId]
          const option = `Transition Option ${index + 1} (leads to encounter ID: '${transition.toEncounterId}'):\n  Condition to check: ${transition.condition}`
          return intro ? `${option}\n  Intro players read straight after your narrative if you take it. It has not happened yet:\n${intro}` : option
        })
        .join("\n")
    : "No explicit transitions defined for this encounter."
  // Ways out that wait for the whole party (../sheet/focus): told, not offered.
  const held = decided ? [] : (packet.graph.heldTransitions ?? [])
  const next = decided?.way && !decided.held ? decided.way : packet.currentEncounter.id
  const heldText = held.length
    ? `\nWays Out Waiting on the Whole Party (not yours to take yet):\n${held.map((transition) => `- '${transition.toEncounterId}': ${transition.condition}`).join("\n")}\nEach is taken only once every hero is pulled in. If what has happened meets one's condition, set "focus" to its id: the party gathers, and it is offered once they are all in.\n`
    : ""
  // The NPCs whose own turn took them out of the encounter for good (`fled`): the only ones the round end may tell gone.
  const gone = packet.characters.live.filter((character) => character.type === "npc" && character.fled).map((character) => character.name)
  // Those hidden by the Hide action, whom only the game's own rolls find (../sheet/hiding).
  const hidden = packet.characters.live.filter((character) => isHidden(character) && !character.fled).map((character) => character.name)

  // What a hero paid in the story, which the game then takes (../sheet/payments).
  const paymentsAsked = purses
    ? `\n${quiet ? 11 : 12}. Always write "payments": every coin a hero handed over this round, such as a toll, a bribe or a gift, or [] when none was. Coins the heroes carry: ${purses} Telling a payment takes nothing from a purse. The game takes only what this list names, so list one the events above already tell as done${quiet ? "" : ", and one your own beats tell"}. Give one entry for each hero and kind of coin: { "from": "<id of the hero who paid>", "to": "<id or name of who has the coins now>", "amount": number, "unit": "cp" | "sp" | "ep" | "gp" | "pp" }. Take the amount from the story or the GM notes, counting everyone paid: 2 gp to each of three porters is 6 gp. Leave out an offer not taken, a price only asked, a promise to pay later, and a payment the game itself told in square brackets, such as "[Mara pays 10 gp.]" or "[Mara buys a rope for 1 gp.]".`
    : ""
  const paymentsShape = purses ? `,\n  "payments": [{ "from": string, "to": string, "amount": number, "unit": string }]` : ""

  const improvisedShape = decided ? "" : `\n  "improvised"?: { "destinationId": string, "backing": "roll" | "scene-fact" | "world-state", "summary": string },`

  return `Adventure: ${packet.adventure.title}
Content Version: ${packet.contentRef.contentVersion}
Content Hash: ${packet.contentRef.contentHash}

Adventure Summary:
${packet.adventure.summary ?? ""}

Current Encounter Title: ${packet.currentEncounter.title}
Current Encounter ID: ${packet.currentEncounter.id}${packet.currentEncounter.objective ? `\nCurrent Encounter Objective: ${packet.currentEncounter.objective}` : ""}
Current Encounter Intro:
${packet.currentEncounter.intro}
Current Encounter GM Notes:
${packet.currentEncounter.gmNotes ?? ""}${packet.session.cast ? `\n\n${packet.session.cast}` : ""}${packet.session.heroIdentity ? `\n\n${packet.session.heroIdentity}` : ""}${packet.session.tagOptions ? `\n\n${packet.session.tagOptions}` : ""}

${
  packet.spatialContext
    ? `Where Everyone Stands:
${packet.spatialContext}
These places and distances are the game's own. Tell nothing that disagrees with them, and move no one yourself: the game moves each character on their own turn.

`
    : ""
}${packet.session.recentTurnHistory}
${packet.session.ledger ? `\n${packet.session.ledger}\n` : ""}${packet.session.sceneState ? `\n${packet.session.sceneState}\n` : ""}${packet.session.worldState ? `\n${packet.session.worldState}\n` : ""}${packet.session.openThreads ? `\n${packet.session.openThreads}\n` : ""}${packet.session.names ? `\n${packet.session.names}\n` : ""}
This Round So Far:
${packet.session.currentRound ?? ""}

Most Recent Action/Event:
${packet.session.mostRecentAction ?? ""}

Roll Context:
${packet.session.rollInfo}

${
  decided
    ? decidedText(packet, decided)
    : `Available Transition Options for '${packet.currentEncounter.id}':
${transitionText}

Allowed nextEncounterId values:
${packet.outputContract.allowedNextEncounterIds.join(", ")}`
}
${heldText}${packet.graph.rescue ? `\n${rescueNote(packet.graph.rescue, packet.currentEncounter.id)}\n` : ""}${packet.session.pace && next === packet.currentEncounter.id ? `\n${packet.session.pace}\n` : ""}${packet.session.focus ? `\n${packet.session.focus}\n` : ""}
Your Task:
${
  decided
    ? `1. The game has settled where the story goes, from what has already happened. Do not weigh it again. Tell the round's end so that it fits.
   Never open a way out the scene does not give: no invented place, no secret passage, hidden stair or tunnel, no fleeing figure or trail to chase, no new lead toward a place no way out names. When the players search for or chase something the notes do not provide, they find nothing more to follow.
2. Set nextEncounterId to '${next}'.
3. ${next === packet.currentEncounter.id ? "This is a round where you are not transitioning." : "This is a round where you are transitioning."}`
    : `1. Decide from what has already happened, including everything this round and roll outcomes. A player's action this round counts even when an NPC spoke after it. If events so far satisfy a listed transition condition, transition now rather than extending a situation that is already resolved. Continue the current encounter only when no listed condition is satisfied yet, or when one depends on a player choice that has not been made.
   A condition is met only when every part of it is. One that needs every hero, or each of them, waits until each has done it: a hero who left or was left out has not. A price, password or check an NPC or the GM notes set on the way on holds as well: no length of fight and no push to end the scene waives it.
   A decision outranks a question. When a player both decides, such as agreeing to go, and asks for more, and an NPC has answered this round, take the decision's transition. A question the players have already answered, in this scene or an earlier one, satisfies a transition that waits on that answer.
   Improvise freely inside the scene, and if a hero cleanly solves the scene's objective through a plausible unlisted approach backed by a settled successful roll, an enemy failing a saving throw against a hero's spell or ability, a resolved utility spell or prop/lock/puzzle beat, a settled scene fact, or a world flag set in this scene, take the listed transition whose destination best matches that outcome and fill "improvised" with { destinationId, backing, summary }. Never open a way out that the listed transitions do not give: no invented destination ID, no secret passage, hidden stair or tunnel, no fleeing figure or trail to chase, no new lead toward a place no listed transition names. When the players search for or chase something the notes do not provide, they find nothing more to follow.
2. If transitioning, set nextEncounterId to one of the listed transition target IDs.
3. If not transitioning, set nextEncounterId to the current encounter ID.`
}
${
    quiet && decided
      ? `4. The round ends on a question waiting for a player's answer, so write no beats. When a hero looked at, listened for, watched or searched something this round and no beat has told what came of it, give it in "found": the hero's id as "who", and one short sentence of what they plainly see or hear, or that there is nothing, from the GM notes. Tell no secret a check should guard, and leave "found" out when every look is told.
`
      : quiet
      ? `4. If a listed transition condition is already met now (including an external round-timed world event matching Scene Round above that closes the scene without waiting on a player choice), take it by setting nextEncounterId to that destination. Never invent a player decision to force an exit. Otherwise, the round ends on a question waiting for a player's answer: keep nextEncounterId on the current encounter and write no beats. When a hero looked at, listened for, watched or searched something this round and no beat has told what came of it, give it in "found": the hero's id as "who", and one short sentence of what they plainly see or hear, or that there is nothing, from the GM notes. Tell no secret a check should guard, and leave "found" out when every look is told.
`
      : `4. Return beats for players. Do not write new player decisions, lines, or internal thoughts for: ${packet.outputContract.playerCharacterNames.join(", ")}. End on the story itself. Never ask the players what they do and never speak to them directly: the game asks for each action.
5. Keep the beats short and new. Lengths count narration and action; an NPC's spoken line is extra and kept brief (at most 2 short sentences, around 25 words).
   - Players have just read everything under 'This Round So Far'. Tell none of it again: no action, roll outcome, description or line of dialogue from this round or from recent turns, and no character repeats what they have already said.
   - A question waiting for a player's answer is not asked again, by anyone, in any words. The game asks the player.
   - If not transitioning: at most 3 short sentences and 50 words. Say what has changed and what the players now face. When a hero looked at, listened for, watched or searched something this round and no beat has told what came of it, tell that first in one sentence, or that there is nothing. When a hero tried something plain this round that took no roll, such as sitting on, touching or lifting a thing, and no beat has told whether it was done, tell that it was, or the plain reason it cannot be. When a hero asked, offered or traded something this round with someone who has no turn of their own, such as a stallkeeper or porter known only from the GM notes or narration, and no beat has answered, that person answers now, in a short narration that settles it from the GM notes. When nothing has changed and every look, act and question is told, such as an NPC waiting on an answer, return no beats: [].
   - If transitioning: at most 2 short sentences and 35 words. The target's intro, listed with its transition option, is shown to players straight after your narrative. Carry the story to where that intro begins and stop. Describe nothing the intro describes. If a hero performed an unrolled check or inspection earlier this round whose plain factual result from the GM notes was never told yet, include that brief fact in 1 sentence before stopping at the intro. Do the same for a question or offer put to someone with no turn of their own that no beat has answered. When the round's own story has already reached where the target's intro begins and no hero inspection remains unanswered, return no beats: [] so nothing is told twice.
   - An event the GM notes call for at this moment may take up to 5 sentences and 90 words.
   - Keep every fact the players need. Give one telling detail, not several, and cut any sentence that only adds mood.
   - No em dashes, en dashes or semicolons.
`
  }6. ${KNOWLEDGE_RULE}
   ${CONTINUITY_RULE}
   The end of the round settles nothing a roll has not settled. No one is killed, captured, bound, disarmed, persuaded or beaten, and no fight, chase or contest is won, unless a roll this round did it. An NPC who tries such a thing begins it here, and it resolves on later turns.
   An NPC who surrenders, lowers weapons, or breaks off fighting to flee in your telling, because the GM notes call for it at this moment, is listed by id in "yields": from then on it is out of the fight and no one's foe (so it will not take Opportunity Attacks). Leave "yields" out otherwise.
   No NPC leaves the scene in your telling: one goes only on its own turn. A condition that needs an NPC gone is met only once its own turn this round took it away.${gone.length ? ` Gone for good this round: ${gone.join(", ")}.` : ""}${
     hidden.length
       ? `\n   Hidden now: ${hidden.join(", ")}. Only the game finds one who hides, by a roll or a notice the story shows. In your telling no one sees, finds, corners or turns straight toward them, and a condition that needs them found is not met.`
       : ""
   }
   Resolve only what happens in ${packet.currentEncounter.id}. A turn from another encounter in the history is over: what was begun there, such as a coin offered or a door left open, is not taken up, settled or narrated now.
   The scene holds only the people and things its intro, GM notes and story have shown. When a player acts toward someone or something not there, the scene does not gain them: they are not found.
${quiet ? `7. In "summary", one short sentence for the playthrough record: what happened this round.` : `7. In "adventurePatch", the playthrough record, kept short since players never read it: "summaryDelta", one short sentence of what happened this round. "characterUpdates", what the round changed of each hero's items and effects, or []. "openThreads", each lead, promise, debt or question this round opened that a later scene or adventure could take up, each {id, title, text} with one sentence of text, and "resolvedThreadIds" for one this round settled. The open threads are what the next adventure is told of this one. What was learned goes in "knowledge", not here.`}
8. In "knowledge", record what characters learned this round that matters later: a secret, a plan, a name, a place, a deadline, who is behind something. A word said aloud to the whole line counts as much as a secret. One sentence each, with "knownBy": the id of every character who saw, heard or was told it. Said or done in the open, it is known to everyone present who could see or hear it. Leave out what anyone can see in the scene now. Private beats are recorded already for those in them. Do not include a character's name in a fact whose "knownBy" includes someone who has not heard that name: refer to them by role or appearance instead (or record separate facts). When someone tells a fact listed under WHO KNOWS WHAT to others, give its id with everyone who knows it now.${packet.session.names ? ` A hero's name heard aloud is recorded already. One learned another way, such as read in a book, has the id "name-<the hero's id>".` : ""} At most 4, or [] when nothing new was learned.
9. Leave out "focus" unless this round brings a major plot point that should pull the whole party in, such as a revelation, a confrontation or the way to the scene's end. Then set it to the id of the present NPC, scene feature or way out it centers on.
10. ${sceneFactsPromptNote()}${
    quiet
      ? ""
      : `\n11. When a player's choice this round meaningfully pleases or upsets a traveling companion (an AI party member or recruited companion present here — e.g. helping someone in need, honoring a vow, standing by them, or acting cruelly/recklessly), record it in "approvalPatch": [{ "npcId": "<companion id>", "delta": -10..10, "reason": "<brief reason>" }]. Omit "approvalPatch" on routine turns.`
  }${paymentsAsked}
${
    quiet
      ? `${packet.session.worldStateContract ? `\n${packet.session.worldStateContract}\n` : ""}
Respond in JSON:
{
  "nextEncounterId": string,
  "knowledge": [...],
  "summary": string,
  "found"?: [{ "who": "<hero id>", "text": string }],${packet.session.worldStateContract ? `\n  "adventurePatch"?: object,` : ""}
  "focus"?: string,${improvisedShape}
  "sceneFacts"?: [{ "id": string, "text": string }],
  "clearSceneFacts"?: string[]${paymentsShape}
}`
      : `${packet.session.worldStateContract ? `\n${packet.session.worldStateContract}\n` : ""}${scene ? `\n${storyRules(scene)}\n` : ""}${packet.session.partyNaming ? `\nOnly when leaving this scene, return "chosenPartyName" with the exact company name the heroes agreed to (up to ${PARTY_NAME_LIMIT} characters). Omit for disagreement, no choice, or a name assigned by an NPC.\n` : ""}
Respond in JSON:
{
  "nextEncounterId": string,
  "beats": [...],
  "knowledge": [...],
  "adventurePatch": object,${packet.session.partyNaming ? `\n  "chosenPartyName"?: string,` : ""}
  "focus"?: string,${improvisedShape}
  "yields"?: string[],
  "awardInspiration"?: { "heroId": string, "trait": string, "reason": string, "passToHeroId"?: string, "begged"?: boolean },
  "approvalPatch"?: [{ "npcId": string, "delta": number, "reason": string }],
  "sceneFacts"?: [{ "id": string, "text": string }],
  "clearSceneFacts"?: string[]${paymentsShape}
}`
  }`
}
