import { BORINA, CROSSING, deliverReading, readingFor } from "../story/road"
import type { AdventureRecord, GmPorts } from "../ports"
import type { InScene } from "../sheet/attack-roll"
import { conditionWords, isHidden } from "../sheet/conditions"
import { afterHarm } from "../sheet/death"
import { type DifficultyMode, difficultyTacticalNote, isPartyWiped, recordHonourWipe, resolveDeathRules } from "../sheet/difficulty"
import { CAST_OFF, castOff, crouched } from "../sheet/cast-off"
import { aboard, floorOf } from "../sheet/drift"
import {
  aiCompanionShouldAct,
  enterCombat,
  hadCombatBeat,
  harmedOther,
  inCombat,
  isHumanPc,
  isOpenSpotlight,
  isParallelExploration,
  noticedInRoll,
  npcShouldAct,
  phaseActor,
  reopenNpcs,
  type ReplyTargetKind,
  turnPhase,
  wasAddressed,
} from "../sheet/encounter-mode"
import { hiddenFrom, searchRoll } from "../sheet/hiding"
import { rollInitiative, surprisedByAmbush } from "../sheet/initiative"
import { legendaryActionsOf, withLegendaryActionsRegained } from "../sheet/legendary-actions"
import { moveBudget, takeMove } from "../sheet/moves"
import { type EncounterFloor, standingWords } from "../sheet/placement"
import { effectiveFloor } from "../sheet/traversal"
import { tacticalMovementSummary } from "../sheet/traversal-preview"
import type { TraversalCreature, TraversalMover } from "../sheet/traversal-solver"
import type { EncounterTraversalRule } from "../sheet/traversal-types"
import { type Lighting, lightingWords } from "../sheet/sight"
import { reactionPhaseOf } from "../sheet/reaction-state"
import { ordered, type PendingReaction, REACTION_WAIT } from "../sheet/reactions"
import { ruledReading } from "../sheet/ruled-turns"
import { type Overboard, throwOverboard } from "../sheet/throw-overboard"
import { applySlotEvent, slotOf } from "../sheet/turn-slot"
import { type StoryScene, withoutSaidAgain } from "../story/clean"
import { type CastOffRule, type SceneCondition, sceneHolds, type SearchRule, type ThrowRule } from "../story/judged"
import { activeVariants, type WorldState } from "../story/world-state"
import { authoredStory, authoredText } from "../story/authored"
import type { StoryBeat } from "../story/beats"
import { diffCharacters } from "../story/merge-turn"
import type { KnownFact } from "../story/knowledge"
import { characterStory, npcStory, type StoryNames, storyNames, storyText } from "../story/render"
import { npcReplay, placesOf } from "../story/replay"
import { sameSetPredicate, sceneStateNote, sceneTurnsOf } from "../story/scene-state"
import { sceneFor } from "../story/turn"
import type { Turn, TurnCharacter } from "../types/adventure"
import type { AdventurePlan } from "../types/adventure-plan"
import { rollD20 } from "../utils/game-utils"
import { areEnemies, sideOf } from "../sheet/sides"
import { between } from "../sheet/space"
import { hasFled, isAiControlledPc, isDead, isDown, isDying, isHumanOwnedSummon, playsForMaster, takesTurn } from "../utils/turn-actors"
import { openingOf } from "../wiki-adventures/active-encounter"
import { gmNotesWithRules, type SafetyRules } from "../wiki-adventures/player-safety"
import type { RuntimeArtifacts } from "../wiki-adventures/types"
import { createAiPcTurnService } from "./ai-pc-turn-service"
import { createExitCheck } from "./exit-check-service"
import { legendaryAfterTurn } from "./legendary-action-service"
import { createNpcTurnBranchService, handleSkipPassNpcTurn, leavesForGood, type NpcRollInfo, type NpcTurnBranchResult, shoveFloor } from "./npc-turn-branch-service"
import { buildDeadCharacterCompletion } from "./npc-turn-effects-service"
import { partyNameNote } from "../story/party-name"
import { buildNpcActionContext, buildNpcActionPrompt, createNpcTurnGenerationService, isNpcOwnBeat, npcWays } from "./npc-turn-generation-service"
import { buildNpcInitiativeOrder, findEncounterInPlan, resolvePlanContextForEncounter } from "./npc-turn-intent-service"
import { finalizeNpcTurnResponse } from "./npc-turn-postprocess-service"
import { ReactionPending } from "./reaction-pending"
import type { TurnReading } from "./roll-requirement-service"
import { sceneRecord } from "./scene-judge-service"

// The encounter's intro as the GM reads it, private paragraphs marked, and its authored source, which each NPC reads as
// it knows it.
// `readers`: the NPCs the encounter marks `readsHeroes`, by id, who are told each hero's past and errand.
type EncounterContext = { intro?: string; introSource?: string; instructions?: string; readers?: string[]; lighting?: Lighting; traversal?: EncounterTraversalRule[]; waterRecovery?: true; shoveOver?: string; searches?: Record<string, SearchRule>; throws?: Record<string, ThrowRule>; castsOff?: Record<string, CastOffRule & { flag: string }> }
type DmEncounterContext = {
  encounterContext: EncounterContext
  sectionContext?: { title?: string; summary?: string }
  sceneContext?: { title?: string; summary?: string }
  adventureOverview?: string
  sectionTitle?: string
  sceneTitle?: string
  rules?: SafetyRules
  // The adventure's heroes start as strangers.
  strangers?: boolean
  // Matches encounters sharing the same continuous physical set (no rest or location change).
  sameScene?: (encounterId: string) => boolean
  // The title of the place an encounter is set in.
  placeOf?: (encounterId: string) => string | undefined
}

// An NPC's own turns in the scene's last three rounds, as a script. An NPC read only the round in front of it, so Bram
// said the same authored line two rounds running and Astrid tried the same failed Athletics four rounds in a row.
// Includes beats where this NPC spoke or acted in roll outcomes and round-ends as well as its own NPC turns.
export function npcEarlierTurns(
  turns: { order?: number; encounterId: string; story: StoryBeat[]; characters: unknown[] }[],
  current: { order?: number; encounterId: string },
  npcId: string,
  sameScene?: (encounterId: string) => boolean
): string {
  const belongs = sameScene ?? ((id: string) => id === current.encounterId)
  const earlier = turns.filter((t) => (t.order ?? 0) < (current.order ?? 0)).sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
  const away = earlier.findIndex((t) => !belongs(t.encounterId))
  return (away < 0 ? earlier : earlier.slice(0, away))
    .slice(0, 3)
    .reverse()
    .map((t) =>
      storyText(
        t.story.filter((b) => isNpcOwnBeat(b, npcId)),
        storyNames(t.characters as TurnCharacter[])
      )
    )
    .filter(Boolean)
    .join("\n\n")
}

// The immediately preceding round of this continuous scene, as this NPC saw it (filtering out private beats it was not
// in). Without this, an NPC acting early in a new round (or just after a same-set beat transition) cannot see another
// character's cue, accusation, or unresolved exchange from the round before.
export function npcPreviousRound(
  turns: { order?: number; encounterId: string; story: StoryBeat[]; characters: unknown[] }[],
  current: { order?: number; encounterId: string },
  npcId: string,
  sameScene?: (encounterId: string) => boolean
): string {
  const belongs = sameScene ?? ((id: string) => id === current.encounterId)
  const prev = turns
    .filter((t) => (t.order ?? 0) < (current.order ?? 0))
    .sort((a, b) => (b.order ?? 0) - (a.order ?? 0))[0]
  if (!prev || !belongs(prev.encounterId)) return ""
  const names = storyNames(prev.characters as TurnCharacter[])
  const text = storyText(npcStory(prev.story, npcId, names), names)
  return text ? text.split("\n\n").slice(-8).join("\n\n") : ""
}

// Where the beats still to be answered begin in an Open Spotlight round: after the last turn an NPC or AI companion
// took in it, or at its start.
export function answeredUpTo(story: readonly StoryBeat[], characters: readonly TurnCharacter[]): number {
  const human = new Set(characters.filter(isHumanPc).map((c) => c.id))
  for (let i = story.length - 1; i >= 0; i--) {
    const { step, character } = story[i].by
    if (step === "npc" || ((step === "reply" || step === "roll") && character && !human.has(character))) return i + 1
  }
  return 0
}

// The beats belonging to the latest human hero turn in Open Spotlight, including any NPC answers already given to it.
// Keeping both the hero's beats and earlier NPC answers in this slice preserves addressing and unseen-hero checks while
// letting `npcShouldAct` see that another NPC already answered this beat.
export function currentOpenBeat(story: readonly StoryBeat[], characters: readonly TurnCharacter[]): StoryBeat[] {
  const human = new Set(characters.filter(isHumanPc).map((c) => c.id))
  let lastHero = -1
  for (let i = story.length - 1; i >= 0; i--) {
    const { step, character } = story[i].by
    if ((step === "reply" || step === "roll") && character && human.has(character)) {
      lastHero = i
      break
    }
  }
  if (lastHero === -1) return [...story]
  let start = 0
  for (let i = lastHero - 1; i >= 0; i--) {
    const { step, character } = story[i].by
    if (step === "npc" || ((step === "reply" || step === "roll") && character && !human.has(character))) {
      start = i + 1
      break
    }
  }
  return story.slice(start)
}

// Whether every hero beat in `beat` was invisible to `npc`: either every acting hero is mechanically Hidden (even from
// a `side: "none"` bystander), or every visible non-reply beat from them is private to characters other than `npc`.
export function actingUnseenByNpc(beat: readonly StoryBeat[], npc: TurnCharacter, characters: readonly TurnCharacter[]): boolean {
  const heroBeats = beat.filter((b) => (b.by.step === "reply" || b.by.step === "roll") && b.by.character)
  if (!heroBeats.length) return false
  const actingIds = [...new Set(heroBeats.map((b) => b.by.character as string))]
  const hiddenFromNpc = hiddenFrom(npc, characters)
  const allHidden = actingIds.every((id) => {
    const actor = characters.find((c) => c.id === id)
    return hiddenFromNpc.some((h) => h.id === id) || (!!actor && isHidden(actor))
  })
  if (allHidden) return true
  const visible = heroBeats.filter((b) => b.kind !== "reply" && b.kind !== "move")
  return visible.length > 0 && characterStory(visible, npc.id).length === 0
}

// Whether the NPC has had a turn in this scene before: it was in one of the rounds played in a row in this encounter
// before this one. An Owlbear that comes out of the trees prowls on its first turn, and may go on its way on a later one.
export function npcHadTurn(turns: { order?: number; encounterId: string; characters: { id: string }[] }[], current: { order?: number; encounterId: string }, npcId: string): boolean {
  const earlier = turns.filter((t) => (t.order ?? 0) < (current.order ?? 0)).sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
  const away = earlier.findIndex((t) => t.encounterId !== current.encounterId)
  return (away < 0 ? earlier : earlier.slice(0, away)).some((t) => t.characters.some((character) => character.id === npcId))
}

// An NPC the encounter marks `waits`, such as a festival vendor, whom no hero has spoken to or gone to since its last
// turn. Five vendors who each took every turn made rounds of nine turns that said little. A pattern on the behavior
// once found them, and missed any vendor whose waiting was written another way.
export function waitsUnaddressed(npc: TurnCharacter, story: readonly StoryBeat[]): boolean {
  if (!("waits" in npc && npc.waits)) return false
  // Addressed is what the story's beats say by id: a line spoken to them, or an action aimed at them. Their first name
  // in the words once counted too, and a vendor named Rose woke when a hero "rose to his feet".
  return !story.some((b) => (b.by.step === "reply" || b.by.step === "roll") && ((b.kind === "line" && b.to === npc.id) || (b.kind === "action" && b.target === npc.id)))
}

/**
 * Whether an AI companion has spoken to or acted on this NPC this round, with nothing from the NPC since. The beat an
 * NPC answers in Open Spotlight is a human hero's (`currentOpenBeat`), so Borina once left a companion in her tent
 * waiting whole rounds for a reading.
 */
export function owedToCompanion(npc: Pick<TurnCharacter, "id">, story: readonly StoryBeat[], characters: readonly TurnCharacter[]): boolean {
  const companions = new Set(characters.filter(isAiControlledPc).map((c) => c.id))
  const since = story.slice(story.map((b) => isNpcOwnBeat(b, npc.id)).lastIndexOf(true) + 1)
  return wasAddressed(
    npc.id,
    since.filter((b) => b.by.character !== undefined && companions.has(b.by.character))
  )
}

/** The lock key of a character, a hero or an NPC, in parallel exploration (../ports `TurnLocks`). */
export const characterKey = (id: string) => `char:${id}`

/**
 * A hero's beat in parallel exploration: their beats from their last reply on, as the NPCs answer it. A roll's beats
 * belong to the reply that asked for it.
 */
export function heroBeat(story: readonly StoryBeat[], heroId: string): StoryBeat[] {
  const start = story.map((b) => b.kind === "reply" && b.by.character === heroId).lastIndexOf(true)
  return story.slice(Math.max(0, start)).filter((b) => (b.by.step === "reply" || b.by.step === "roll") && b.by.character === heroId)
}

/**
 * The NPCs who answer one hero's beat in parallel exploration, by structured ids only, zero model calls. As in one lane
 * (`npcShouldAct`), every beat may have its answer:
 * 1. Every NPC the beat speaks to or acts on, `waits` NPCs included.
 * 2. A `proactive` NPC that has not acted this round, once a round.
 * 3. Otherwise, with no one addressed and no `proactive` NPC answering, one lead NPC that is neither `waits` nor
 *    `silent` and that the hero is not hidden from: one who has not spoken in this scene first, then one who has not
 *    spoken this round, then one no other beat holds, then the highest initiative.
 */
export function selectScopedNpcsForBeat(args: {
  characters: readonly TurnCharacter[]
  story: readonly StoryBeat[]
  beat: readonly StoryBeat[]
  hadTurn?: (npcId: string) => boolean
  hiddenFromNpc?: (npc: TurnCharacter) => boolean
  held?: (npcId: string) => boolean
  // The NPC the hero clicked before sending, which the beat is addressed to whatever its words say.
  clicked?: string
  // Kind of stage target clicked ("exit" skips unaddressed lead fallback so NPCs do not chase departing heroes).
  clickedKind?: ReplyTargetKind
}): string[] {
  const { characters, story, beat } = args
  const flag = (npc: TurnCharacter, key: "waits" | "silent" | "proactive") => !!(npc as TurnCharacter & Partial<Record<typeof key, true>>)[key]
  const active = characters.filter((c) => c.type === "npc" && !isHumanOwnedSummon(c, characters) && !isDead(c) && !hasFled(c) && !isDown(c) && takesTurn(c))
  const spokeThisRound = (id: string) => story.some((b) => isNpcOwnBeat(b, id))
  const spokeInBeatRoll = (id: string) => beat.some((b) => b.by.step === "roll" && b.kind === "line" && b.speaker === id)
  const addressed = active.filter(
    (npc) =>
      (npc.id === args.clicked || wasAddressed(npc.id, beat) || (!flag(npc, "waits") && noticedInRoll(npc.id, beat))) &&
      (flag(npc, "proactive") || !spokeInBeatRoll(npc.id))
  )
  const proactive = active.filter((npc) => flag(npc, "proactive") && !spokeThisRound(npc.id) && !addressed.includes(npc))
  const chosen = [...addressed, ...proactive]
  if (!chosen.length && args.clickedKind !== "exit" && !beat.some((b) => b.by.step === "roll" && b.kind === "line" && !b.spell && Boolean(b.speaker))) {
    const rank = (npc: TurnCharacter) => [args.hadTurn?.(npc.id) ? 1 : 0, spokeThisRound(npc.id) ? 1 : 0, args.held?.(npc.id) ? 1 : 0]
    const lead = active
      .filter((npc) => !flag(npc, "waits") && !flag(npc, "silent") && !args.hiddenFromNpc?.(npc))
      .sort((a, b) => {
        const ra = rank(a)
        const rb = rank(b)
        for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i]
        return (b.initiative ?? 0) - (a.initiative ?? 0)
      })[0]
    if (lead) chosen.push(lead)
  }
  return chosen.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0)).map((npc) => npc.id)
}

/** What the GM reads of an authored encounter for an NPC's turn. */
export function authoredDmContext(
  artifacts: RuntimeArtifacts,
  encounterId: string,
  names: StoryNames,
  { difficulty, partyName, world }: { difficulty?: DifficultyMode; partyName?: string; world?: Partial<WorldState> } = {}
): DmEncounterContext {
  const encounter = artifacts.encounters[encounterId]
  const introSource = openingOf(encounter, world) ?? encounter?.sections.body ?? ""
  // An NPC on the turn goes by its sheet's id, which may differ from the id the encounter lists it under.
  const readers = (encounter?.npcRefs ?? []).filter((ref) => ref.readsHeroes).flatMap((ref) => [ref.id, artifacts.characterSheets.npcs[ref.id]?.sheet.id ?? ref.id])
  const searches = (encounter?.npcRefs ?? []).flatMap((ref) => (ref.searches ? [[artifacts.characterSheets.npcs[ref.id]?.sheet.id ?? ref.id, ref.searches] as const] : []))
  const throws = (encounter?.npcRefs ?? []).flatMap((ref) => (ref.throwsOverboard ? [[artifacts.characterSheets.npcs[ref.id]?.sheet.id ?? ref.id, ref.throwsOverboard] as const] : []))
  const drift = encounter?.drift
  const castsOff = (encounter?.npcRefs ?? []).flatMap((ref) => (ref.castsOff && drift ? [[artifacts.characterSheets.npcs[ref.id]?.sheet.id ?? ref.id, { ...ref.castsOff, flag: drift.flag }] as const] : []))
  const resolvedDeath = resolveDeathRules(artifacts.manifest.playerDeath, difficulty)
  const rules = { ...artifacts.manifest, premise: artifacts.manifest.npcPremise ?? artifacts.manifest.premise, playerDeath: resolvedDeath.playerDeath }
  const tacticalNote = difficultyTacticalNote(difficulty)
  const baseInstructions = encounter ? gmNotesWithRules(rules, encounter.sections.gmNotes) : undefined
  const instructions = [baseInstructions, ...activeVariants(world, encounter?.variants).gmNotes, tacticalNote, partyNameNote(partyName)].filter(Boolean).join("\n\n") || undefined
  return {
    encounterContext: encounter
      ? {
          intro: authoredText(introSource, names),
          introSource,
          ...(instructions ? { instructions } : {}),
          ...(readers.length ? { readers } : {}),
          ...(encounter.lighting ? { lighting: encounter.lighting } : {}),
          ...(encounter.traversal?.length ? { traversal: encounter.traversal } : {}),
          ...(encounter.waterRecovery ? { waterRecovery: true as const } : {}),
          ...(encounter.shoveOver ? { shoveOver: encounter.shoveOver } : {}),
          ...(searches.length ? { searches: Object.fromEntries(searches) } : {}),
          ...(throws.length ? { throws: Object.fromEntries(throws) } : {}),
          ...(castsOff.length ? { castsOff: Object.fromEntries(castsOff) } : {}),
        }
      : {},
    adventureOverview: artifacts.manifest.summary || undefined,
    rules,
    strangers: artifacts.manifest.strangers,
    sameScene: sameSetPredicate(artifacts.encounters, encounterId),
    placeOf: placesOf(artifacts),
  }
}

type SceneRow = { order?: number; encounterId: string; title?: string; story: StoryBeat[]; characters: { id: string }[] }

/**
 * The story an NPC's new lines are checked against (`withoutSaidAgain`): all of this scene, and from the scenes before
 * it every line of more than three words. It reads those now (../story/replay), and might give one again. A short
 * answer, such as "Not yet.", may be the right one twice.
 */
export function saidBefore<T extends SceneRow>(turns: readonly T[], turn: T, sameScene?: (encounterId: string) => boolean): StoryBeat[] {
  const scene = sceneTurnsOf(turns, turn, sameScene)
  const before = turns.filter((t) => (t.order ?? 0) < (turn.order ?? 0) && !scene.includes(t))
  return [...before.flatMap((t) => t.story.filter((b) => b.kind === "line" && b.text.split(" ").filter(Boolean).length > 3)), ...scene.flatMap((t) => t.story)]
}

/** What an NPC has done and seen in the scene before its turn, and with these heroes before the scene, for its prompt. */
export function npcSceneSoFar(
  turns: SceneRow[],
  turn: SceneRow & { sceneFacts?: Turn["sceneFacts"] },
  npc: TurnCharacter,
  characters: TurnCharacter[],
  { sameScene, placeOf }: Pick<DmEncounterContext, "sameScene" | "placeOf"> = {}
) {
  const hiddenIds = new Set(characters.filter((c) => c.id !== npc.id && (isHidden(c) || hiddenFrom(npc, characters).some((h) => h.id === c.id))).map((c) => c.id))
  return {
    replay: npcReplay(npc, characters, { turns, turn, sameScene, placeOf }),
    earlier: npcEarlierTurns(turns, turn, npc.id, sameScene),
    previousRound: npcPreviousRound(turns, turn, npc.id, sameScene),
    sceneState: sceneStateNote({ sceneTurns: sceneTurnsOf(turns, turn, sameScene), characters, sceneFacts: turn.sceneFacts, viewer: npc.id, hiddenIds }),
    firstTurn: !npcHadTurn(turns, turn, npc.id),
  }
}

/**
 * What an NPC's turn is asked with: its prompt, the floor as it stands now, who hides from it and where it may go. D20
 * Bench asks its NPC tests with this too, so a test reads what play reads.
 */
export function npcTurnAsk(
  args: Omit<Parameters<typeof buildNpcActionContext>[0], "standing" | "encounterContext"> & {
    // The encounter's floor as the adventure drew it, and the state that changes it.
    rawFloor?: Awaited<ReturnType<typeof floorOf>>
    adventure?: Partial<Pick<AdventureRecord, "hazards" | "worldObjects" | "worldState" | "clock">> | null
    scene: StoryScene
    encounterContext?: EncounterContext
    // It has had no turn in this scene before (`npcHadTurn`): it does not go on its way on this one.
    firstTurn?: boolean
    // Whom the encounter has this turn search for, which may be nobody (`looksNow`). Left out, the NPC chooses.
    among?: readonly string[]
  }
) {
  const { turn, npc, encounterContext, worldState, among } = args
  const floor = args.rawFloor
    ? effectiveFloor(args.rawFloor, {
        encounterId: turn.encounterId,
        characters: turn.characters,
        hazards: args.adventure?.hazards,
        worldObjects: args.adventure?.worldObjects,
        worldState: worldState ?? args.adventure?.worldState,
        nowSeconds: args.adventure?.clock?.seconds,
      })
    : undefined
  // Who hides from it and it has not found (../sheet/hiding): it is not told where they stand, and may search.
  const hiders = hiddenFrom(npc, turn.characters)
  const visibleToNpc = turn.characters.filter((character) => !hiders.includes(character))
  const npcTactical = floor
    ? tacticalMovementSummary({
        floor,
        mover: npc as TraversalMover,
        characters: visibleToNpc as readonly TraversalCreature[],
        fight: true,
        lighting: encounterContext?.lighting,
        hazards: args.adventure?.hazards,
        encounterId: turn.encounterId,
        respectVisibility: false, // already filtered by hiders
      })
    : undefined
  const reading = turn.encounterId === CROSSING && npc.id === BORINA ? readingFor(turn.story, args.answering) : undefined
  const npcActionContext = buildNpcActionContext({
    ...args,
    standing:
      [
        floor ? standingWords(visibleToNpc, floor) : undefined,
        npcTactical,
        encounterContext?.lighting ? lightingWords(encounterContext.lighting, turn.characters) : undefined,
      ]
        .filter(Boolean)
        .join("\n") || undefined,
  })
  // Where it may go on the floor: the places and the others here.
  const ways = floor ? npcWays(npc, turn.characters, floor) : undefined
  const prompt = buildNpcActionPrompt({
    contextString: reading
      ? npcActionContext.contextString + "\nPayment settled. Give one personal image and one omen now to " + reading.character +
        (reading.roadAction === "private-reading" ? ". Whisper it privately. No public line." : ".")
      : npcActionContext.contextString,
    npcDetails: npcActionContext.npcDetails,
    noteRules: npcActionContext.noteRules,
    unanswered: npcActionContext.unanswered,
    npc,
    alivePlayerCharacters: npcActionContext.alivePlayerCharacters,
    deadPlayerCharacters: npcActionContext.deadPlayerCharacters,
    scene: args.scene,
    ways: ways && { words: ways.words, feet: moveBudget(npc, turn.characters) },
    firstTurn: args.firstTurn,
    hidden: hiders.filter((character) => !among?.length || among.includes(character.id)).map((character) => character.name),
    looks: among && among.length > 0,
    unsuspecting: sideOf(npc) === "none",
    fight: turn.mode === "combat",
  })
  return { prompt, npcActionContext, floor, hiders, ways }
}

/**
 * Whom an NPC's turn goes to searching for, where the encounter settles it (`searches`): those who hide from it on its
 * own side of a boat's rail, or nobody while it may not look. Undefined where it chooses its own turn.
 */
export function looksNow(args: { turn: Turn; npc: TurnCharacter; searches?: SearchRule; worldState?: Partial<WorldState>; floor?: EncounterFloor }): string[] | undefined {
  const { turn, npc, searches, worldState, floor } = args
  if (!searches) return undefined
  const record = sceneRecord({ turn, worldState, floor })
  const holds = (condition?: SceneCondition) => !!condition && sceneHolds(condition, record, {}) === true
  const deck = (c: TurnCharacter) => !!floor?.vessel && !!c.position && aboard(floor.vessel, c.position)
  const near = holds(searches.when) ? hiddenFrom(npc, turn.characters as TurnCharacter[]).filter((other) => deck(other) === deck(npc)) : []
  return near.length ? near.map((other) => other.id) : holds(searches.never) ? [] : undefined
}

/**
 * The turn of an NPC the encounter has put someone overboard (`throwsOverboard`), as the engine plans it over `floor`,
 * the floor as it stands. Undefined where the rule does not hold, or there is nothing to do toward it: the NPC chooses.
 */
export function throwsNow(args: { turn: Turn; npc: TurnCharacter; context?: EncounterContext; worldState?: Partial<WorldState>; rawFloor?: EncounterFloor; floor?: EncounterFloor }): Overboard | undefined {
  const { turn, npc, context, worldState, rawFloor, floor } = args
  const rule = context?.throws?.[npc.id]
  const target = rule && (turn.characters as TurnCharacter[]).find((c) => c.id === rule.who)
  if (!rule || !target || !floor || npc.yielded || isDead(target) || hasFled(target)) return undefined
  if (sceneHolds(rule.when, sceneRecord({ turn, worldState, floor: rawFloor }), {}) !== true) return undefined
  return throwOverboard({ npc: npc as InScene, target: target as InScene, present: turn.characters as InScene[], floor: shoveFloor(floor, context), lighting: context?.lighting })
}

/**
 * The turn of an NPC the encounter has cut its boat loose (`castsOff`), as the engine plans it, with the authored words
 * that tell it. Undefined once the boat is adrift, and wherever the turn is the NPC's own to choose (../sheet/cast-off).
 */
export function castsOffNow(args: { turn: Turn; npc: TurnCharacter; context?: EncounterContext; worldState?: Partial<WorldState>; rawFloor?: EncounterFloor; floor?: EncounterFloor }) {
  const { turn, npc, context, worldState, rawFloor, floor } = args
  const rule = context?.castsOff?.[npc.id]
  if (!rule || !floor || npc.yielded || worldState?.flags?.[rule.flag] === true) return undefined
  const going = sceneHolds(rule.when, sceneRecord({ turn, worldState, floor: rawFloor }), {}) === true
  const plan = castOff({ npc: npc as InScene, present: turn.characters as InScene[], floor, at: rule.at, going })
  return plan && { ...plan, told: plan.cuts ? rule.cuts : rule.stands }
}

export function createNpcTurnService(ports: GmPorts) {
  const { processAiPcTurn } = createAiPcTurnService(ports)
  const { resolveNpcTurnRollOrDirectBranch } = createNpcTurnBranchService(ports)
  const { generateNpcAction } = createNpcTurnGenerationService(ports)
  const exitMet = createExitCheck(ports)
  // The story length of each round last asked whether a way out was met, so a job that plays no one new asks nothing.
  const asked = new Map<string, number>()
  const isLocalWikiAdventure = ports.content.isWikiAdventure.bind(ports.content)
  const loadWikiAdventureRuntime = ports.content.loadWikiRuntime.bind(ports.content)
  async function resolveDmContext(settingId: string, planId: string, encounterId: string, names: StoryNames, difficulty?: DifficultyMode, partyName?: string, world?: Partial<WorldState>): Promise<DmEncounterContext> {
    if (isLocalWikiAdventure(settingId, planId)) {
      const { artifacts } = await loadWikiAdventureRuntime(settingId, planId)
      return authoredDmContext(artifacts, encounterId, names, { difficulty, partyName, world })
    }

    const plan = (await ports.content.loadLegacyPlan(settingId, planId)) as AdventurePlan
    if (!plan || !plan.id || !plan.sections || !plan.title) {
      throw new Error("Adventure plan is missing required fields or could not be loaded")
    }
    const planContext = resolvePlanContextForEncounter(plan, encounterId)
    const encounter = findEncounterInPlan(plan, encounterId)
    return {
      ...planContext,
      encounterContext: encounter ? { intro: encounter.intro, instructions: encounter.instructions } : {},
    }
  }

  async function processNpcTurnWithLLM({
    turn,
    npcId,
    encounterContext,
    sectionContext,
    sceneContext,
    adventureOverview,
    knowledge,
    strangers,
    replay,
    earlier,
    previousRound,
    worldState,
    sceneState,
    rules,
    resume,
    firstTurn,
    answering,
  }: {
    turn: Turn
    npcId: string
    encounterContext?: EncounterContext
    sectionContext?: { title?: string; summary?: string }
    sceneContext?: { title?: string; summary?: string }
    adventureOverview?: string
    // The adventure's facts, of which the NPC reads its own.
    knowledge?: KnownFact[]
    // The adventure's heroes start as strangers: the NPC is told whose names it has not heard.
    strangers?: boolean
    // What passed between the NPC and the heroes here in earlier scenes (../story/replay).
    replay?: string
    // The NPC's own turns in the scene's earlier rounds.
    earlier?: string
    // The immediately preceding round of this scene as this NPC saw it.
    previousRound?: string
    // Adventure world state (attitudes, companion approvals, cross-scene NPC goals).
    worldState?: Partial<WorldState>
    // Settled state of this scene visible to this NPC (../story/scene-state).
    sceneState?: string
    // The adventure's rules: with `playerDeath: false` a hero the NPC would kill is left Stable instead.
    rules?: SafetyRules
    // The turn played again after a hero's reaction was answered: what the NPC meant to do and all it had settled.
    resume?: PendingReaction["resume"]
    // It has had no turn in this scene before (`npcHadTurn`): it does not go on its way on this one.
    firstTurn?: boolean
    // Parallel exploration: the hero whose beat it answers (`processScopedNpcAnswer`).
    answering?: string
  }): Promise<{
    updatedCharacters: TurnCharacter[]
    beatsToAppend: StoryBeat[]
    actionSummary: string
    rollInfo?: NpcRollInfo
    effects?: Array<{ targetId: string; equipmentToAdd?: Array<{ name: string; description?: string }> }>
  }> {
    console.log("[LLM] Starting NPC turn:", {
      npc: npcId,
      encounter: turn.encounterId,
    })

    // 1. LLM decides NPC action
    const npc = turn.characters.find((c) => c.id === npcId)
    if (!npc) throw new Error("NPC not found")

    // NPC turn processing

    const rawFloor = await floorOf(ports.content, turn)
    const advForFloor =
      rawFloor && ports.store?.getAdventure
        ? await ports.store.getAdventure({ adventureId: turn.adventureId }).catch(() => null)
        : null
    const scene = await sceneFor(ports, turn)
    const among = looksNow({ turn, npc, searches: encounterContext?.searches?.[npc.id], worldState, floor: rawFloor })
    const { prompt: prompt1, npcActionContext, floor, hiders, ways } = npcTurnAsk({
      turn,
      npc,
      rawFloor,
      adventure: advForFloor,
      scene,
      encounterContext,
      sectionContext,
      sceneContext,
      adventureOverview,
      knowledge,
      strangers,
      replay,
      earlier,
      previousRound,
      worldState,
      sceneState,
      relationships: rules?.relationships,
      firstTurn,
      answering,
      among,
    })

    console.log(
      "[LLM] NPC action prompt:",
      JSON.stringify(
        {
          promptLength: prompt1.length,
          npc: npc.name,
          npcEquipment: npcActionContext.npcEquipmentList,
          targetPlayers: npcActionContext.playerCharacters.length,
        },
        null,
        2
      )
    )

    // A turn played again keeps what the NPC meant to do the first time. A turn a spell rules (Command's word, Fear's
    // flight) is the rule's, and the model is not asked (../sheet/ruled-turns).
    // So is one the encounter has him give to putting someone overboard, as the engine plans it (../sheet/throw-overboard).
    const ruled = ruledReading(npc, turn.characters, floor)
    const overboard = ruled || resume ? undefined : throwsNow({ turn, npc, context: encounterContext, worldState, rawFloor, floor })
    const line = ruled || overboard ? undefined : castsOffNow({ turn, npc, context: encounterContext, worldState, rawFloor, floor })
    const settled = ruled?.ruling.text ?? overboard?.summary
    const chosen =
      (resume?.action as Awaited<ReturnType<typeof generateNpcAction>> | undefined) ??
      (line ? { actionSummary: line.told, beats: authoredStory(line.told, scene), actionType: "pass" as const, effects: [] } : undefined) ??
      (settled ? { actionSummary: settled, beats: [], actionType: "other" as const, effects: [] } : await generateNpcAction(prompt1, npc.id, ways?.ids, among?.length ? "only" : !among && hiders.length > 0, turn.mode === "combat", npc.type === "npc" && !!npc.neverYields))
    // One that goes on its way on its first turn in the scene stays in it: the player gets a turn to answer it. One that
    // has yielded attacks no one, whatever the model chose: its turn passes with nothing told.
    const actionResult =
      chosen.actionType === "leave" && firstTurn
        ? { ...chosen, actionType: "pass" as const }
        : npc.yielded && chosen.actionType === "attack"
          ? { ...chosen, actionType: "pass" as const, beats: [], effects: [] }
          : chosen
    // Where its turn takes it, as it named: walked over the floor within its Speed, with the Dash action for one that
    // runs away (../sheet/moves `takeMove`).
    const others = turn.characters.filter((other) => other.id !== npc.id && !isDead(other) && !hasFled(other))
    // One that flees with nowhere named runs straight away from the nearest enemy on its feet, so it leaves the
    // reach of those beside it and draws their Opportunity Attacks as any move does (SRD 5.2.1).
    const from = npc.position
    const awayFrom =
      !actionResult.moveTo && actionResult.actionType === "flee" && from
        ? others
            .filter((other) => other.position && !isDown(other) && areEnemies(npc, other))
            .sort((a, b) => between(a.position!, from) - between(b.position!, from))[0]?.id
        : undefined
    const own = line
      ? line.cuts ? undefined : line.move
      : floor && from && (actionResult.moveTo || awayFrom) && !ruled
        ? takeMove({
            floor,
            mover: npc as Parameters<typeof takeMove>[0]["mover"],
            others: others as Parameters<typeof takeMove>[0]["others"],
            ask: actionResult.moveTo
              ? { to: actionResult.moveTo, ...(actionResult.stance ? { stance: actionResult.stance, ...(actionResult.against ? { other: actionResult.against } : {}) } : {}) }
              : { away: awayFrom },
            dash: actionResult.actionType === "flee",
          })
        : undefined

    console.log("[LLM] NPC action response:", {
      actionType: actionResult.actionType,
      beats: actionResult.beats.length,
      quality: actionResult.beats.length && actionResult.actionSummary ? "complete" : "incomplete",
      hasDialogue: actionResult.beats.some((b) => b.kind === "line"),
      hasEffects: !!actionResult.effects?.length,
      moveTo: actionResult.moveTo ?? "none",
      moved: own?.feet ?? 0,
    })

    // A turn with no roll is not read again: waiting, holding back, leaving for good, or dying. One that goes somewhere
    // walks there first, and those whose reach it leaves may strike as it does. One that leaves and is still up is gone.
    // One at the line of a boat crouches over it with the Dodge action, or cuts it, which the round's end reads.
    const atLine = <R extends Pick<NpcTurnBranchResult, "beatsToAppend" | "updatedCharacters">>(went: R): R =>
      !line
        ? went
        : line.cuts
          ? { ...went, beatsToAppend: [...went.beatsToAppend, { kind: "feature", by: { step: "npc", character: npc.id }, character: npc.id, name: CAST_OFF, text: `${npc.name} casts off.` }] }
          : { ...went, updatedCharacters: crouched(went.updatedCharacters, npc.id) }
    const still = actionResult.actionType === "skip" || actionResult.actionType === "pass" || actionResult.actionType === "yield" || leavesForGood(actionResult.actionType)
    if (still && own) {
      const settledTurn = await resolveNpcTurnRollOrDirectBranch({
        turn,
        npc,
        actionResult,
        encounterContext,
        npcActionContext: { contextString: npcActionContext.contextString, npcDetails: npcActionContext.npcDetails, playerCharacters: npcActionContext.playerCharacters },
        scene,
        rules,
        reading: { roll: null, move: own },
        resume: resume && { reading: resume.reading as TurnReading, dice: resume.dice, answers: resume.answers },
      }).catch((error) => {
        if (error instanceof ReactionPending) throw new ReactionPending(error.offer, error.text, { ...error.resume, action: chosen })
        throw error
      })
      const went = atLine(settledTurn)
      const gone = leavesForGood(actionResult.actionType)
      const gaveUp = actionResult.actionType === "yield"
      return finalizeNpcTurnResponse({
        actionSummary: actionResult.actionSummary,
        updatedCharacters: went.updatedCharacters.map((character) =>
          character.id !== npc.id || isDown(character) ? character : gone ? { ...character, fled: true as const } : gaveUp ? { ...character, yielded: true as const } : character
        ),
        rollInfo: undefined,
        effects: went.effects,
        beatsToAppend: went.beatsToAppend,
        npcId: npc.id,
      })
    }
    if (still || actionResult.actionType === "die") {
      return atLine(
        handleSkipPassNpcTurn({
          turn,
          npc,
          actionResult,
          scene,
          meter: ports.meter,
        })
      )
    }

    // A turn given to searching is the Search action: a Perception check against the Stealth of whoever hides from it,
    // which the engine asks for with no read of the model's (../sheet/hiding `searchRoll`).
    const seek = actionResult.actionType === "search" ? searchRoll(npc, among?.length ? turn.characters.filter((c) => c.id === npc.id || among.includes(c.id)) : turn.characters, encounterContext?.lighting) : undefined
    const branchResult: Omit<NpcTurnBranchResult, "actionSummary"> = await resolveNpcTurnRollOrDirectBranch({
      turn,
      npc,
      actionResult,
      encounterContext,
      npcActionContext: {
        contextString: npcActionContext.contextString,
        npcDetails: npcActionContext.npcDetails,
        playerCharacters: npcActionContext.playerCharacters,
      },
      scene,
      rules,
      resume: resume && { reading: resume.reading as TurnReading, dice: resume.dice, answers: resume.answers },
      ...(seek ? { reading: { roll: seek } } : overboard ? { reading: overboard.reading } : {}),
      ...(seek && among?.length ? { among } : {}),
      own,
    }).catch((error) => {
      // A turn that stops to ask a player keeps what the NPC meant to do, so it is not asked of the model again.
      if (error instanceof ReactionPending) throw new ReactionPending(error.offer, error.text, { ...error.resume, action: chosen })
      throw error
    })

    const updatedCharacters = branchResult.updatedCharacters
    const rollInfo = branchResult.rollInfo
    const effects = branchResult.effects
    const beatsToAppend = branchResult.beatsToAppend

    return finalizeNpcTurnResponse({
      actionSummary: actionResult.actionSummary,
      updatedCharacters,
      rollInfo,
      effects,
      beatsToAppend,
      npcId: npc.id,
    })
  }

  // Parallel exploration: the NPCs who answer this hero's beat as the turn now stands, zero model calls.
  async function scopedNpcsFor(turnId: string, heroId: string, clicked?: string, clickedKind?: ReplyTargetKind): Promise<string[]> {
    const turn = await ports.store.getTurn({ turnId })
    if (!turn) return []
    const characters = turn.characters as TurnCharacter[]
    const hero = characters.find((c) => c.id === heroId)
    const allTurns = await ports.store.getTurns({ adventureId: turn.adventureId })
    const beat = heroBeat(turn.story, heroId)
    return selectScopedNpcsForBeat({
      characters,
      story: turn.story,
      beat,
      hadTurn: (id) => npcHadTurn(allTurns, turn, id),
      hiddenFromNpc: (npc) => actingUnseenByNpc(beat, npc, characters) || (!!hero && hiddenFrom(npc, characters).some((h) => h.id === hero.id)),
      held: (id) => ports.locks?.held(characterKey(id)) ?? false,
      clicked,
      clickedKind,
    })
  }

  /**
   * Parallel exploration: the NPCs `npcIds` answer one hero's beat, each asked holding no commit and merged into the
   * turn in one (../ports `TurnLocks`). The caller holds their keys. An answer is tagged with the hero it is for, and
   * the focus moment it belongs to. One written while combat broke out elsewhere is dropped: blades are out. An NPC
   * whose answer starts a fight starts combat.
   */
  async function processScopedNpcAnswer({ turnId, heroId, npcIds, focusId }: { turnId: string; heroId: string; npcIds: readonly string[]; focusId?: string }) {
    if (!npcIds.length) return
    const locks = ports.locks
    const commit = <T>(fn: () => Promise<T>) => (locks ? locks.commit(turnId, fn) : fn())
    const first = await ports.store.getTurn({ turnId })
    if (!first) return
    const adventure = await ports.store.getAdventure({ adventureId: first.adventureId })
    if (!adventure) return
    const context = await resolveDmContext(adventure.settingId, adventure.planId, first.encounterId, storyNames(first.characters), adventure.difficulty, adventure.partyName, adventure.worldState)
    const allTurns = await ports.store.getTurns({ adventureId: first.adventureId })
    for (const npcId of npcIds) {
      const turn = await ports.store.getTurn({ turnId })
      if (!turn || inCombat(turn)) return
      const characters = turn.characters as TurnCharacter[]
      const npc = characters.find((c) => c.id === npcId && c.type === "npc")
      if (!npc || !takesTurn(npc) || isDead(npc) || hasFled(npc)) continue
      let result: Awaited<ReturnType<typeof processNpcTurnWithLLM>>
      try {
        result = await processNpcTurnWithLLM({
          turn: { ...turn, id: turn._id, characters: characters.map((c) => (c.id === npc.id ? withLegendaryActionsRegained(c) : c)) },
          npcId: npc.id,
          encounterContext: context.encounterContext,
          sectionContext: context.sectionContext,
          sceneContext: context.sceneContext,
          adventureOverview: context.adventureOverview,
          knowledge: adventure.knowledge,
          strangers: context.strangers,
          ...npcSceneSoFar(allTurns, turn, npc, characters, context),
          worldState: adventure.worldState,
          rules: context.rules,
          answering: heroId,
        })
      } catch (error) {
        if (error instanceof ReactionPending) {
          // The answer has written nothing. The round waits on the hero's answer, as in one lane.
          // If this NPC already answered an earlier hero this round, reopen its slot so turnPhase and
          // processNpcTurnsAfterCurrent resume it instead of treating the reaction as an orphan.
          const reopen = slotOf(npc).phase === "complete" ? [{ id: npc.id, character: applySlotEvent(npc, { type: "reset" }) }] : undefined
          await commit(() =>
            ports.store.mergeTurn({
              turnId,
              ...(reopen ? { patchCharacters: reopen } : {}),
              reaction: {
                status: "offered" as const,
                offer: error.offer,
                text: error.text,
                expiresAt: Date.now() + REACTION_WAIT,
                npc: npc.id,
                resume: { action: error.resume.action, reading: error.resume.reading, dice: error.resume.dice, answers: error.resume.answers },
              },
              updatedAt: Date.now(),
            })
          )
          return
        }
        console.error("[LLM] Scoped NPC answer failed:", npc.name, error)
        return
      }
      const answered = { ...turn, story: turn.story.filter((b) => !b.by.for || b.by.for === heroId) }
      const fresh = withoutSaidAgain(result.beatsToAppend, saidBefore(allTurns, answered, context.sameScene))
      const sitter = turn.encounterId === CROSSING && npc.id === BORINA ? readingFor(turn.story, heroId) : undefined
      const freshBeats = sitter ? deliverReading(sitter, fresh) : fresh
      const ended = result.updatedCharacters.map(afterHarm)
      const legendary = ended.some((character) => legendaryActionsOf(character))
        ? legendaryAfterTurn({ characters: ended, endedId: npc.id, floor: await floorOf(ports.content, turn), rules: { playerDeath: context.rules?.playerDeath } })
        : { characters: ended, beats: [] }
      const beats = [...freshBeats, ...legendary.beats].map((b) => ({ ...b, by: { ...b.by, for: heroId, ...(focusId ? { focus: focusId } : {}) } }))
      const fights = hadCombatBeat(freshBeats) || harmedOther(characters, legendary.characters, npc.id)
      const stopped = await commit(async () => {
        const latest = await ports.store.getTurn({ turnId })
        const live = await ports.store.getAdventure({ adventureId: turn.adventureId })
        const current = (live as { currentTurnId?: string } | null)?.currentTurnId
        if (!latest || (current !== undefined && current !== turnId)) return true
        // Combat broke out in another beat while this NPC was thinking: its exploration answer is dropped.
        if (inCombat(latest)) return true
        const merged = await ports.store.mergeTurn({ turnId, appendStory: beats, patchCharacters: diffCharacters(characters, legendary.characters), updatedAt: Date.now() })
        if (!fights) return false
        const ambush = surprisedByAmbush(merged.characters as TurnCharacter[], npc.id)
        const started = enterCombat(
          merged.characters as TurnCharacter[],
          (c, ctx) => rollInitiative(c, rollD20(), rollD20(), ctx),
          npc.id,
          { surprised: ambush }
        )
        await ports.store.mergeTurn({ turnId, mode: started.mode, patchCharacters: diffCharacters(merged.characters as TurnCharacter[], started.characters), updatedAt: Date.now() })
        return true
      })
      if (stopped) return
    }
  }

  async function processNpcTurnsAfterCurrent(turnId: string) {
    const limit = ports.npcTurnsPerCall ?? Number.POSITIVE_INFINITY
    let played = 0
    const npcRequestId = Math.random().toString(36).substring(7)
    console.log(`[NPC:${npcRequestId}] Starting NPC turns processing:`, {
      turnId: turnId.toString(),
    })

    let turn = await ports.store.getTurn({ turnId })
    if (!turn) throw new Error("Turn not found")

    console.log(
      `[NPC:${npcRequestId}] Loaded turn`,
      JSON.stringify(
        {
          turnId: turn._id.toString(),
          adventureId: turn.adventureId.toString(),
          encounterId: turn.encounterId,
          beats: turn.story.length,
          characterCount: turn.characters.length,
          characters: turn.characters.map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type,
            hasReplied: c.hasReplied,
            isComplete: c.isComplete,
            initiative: c.initiative,
          })),
        },
        null,
        2
      )
    )

    const adventure = await ports.store.getAdventure({ adventureId: turn.adventureId })
    if (!adventure) throw new Error(`Adventure not found for ID: ${turn.adventureId.toString()}`)

    // Parallel exploration on a host that runs it (../ports `TurnLocks`): each hero's beat was answered as it was
    // taken. Here only AI companions play while a hero is still out, and once all are done, a `proactive` NPC that has
    // not acted this round, before the round ends.
    let scoped = !!ports.locks && isParallelExploration(turn, adventure.spotlight)
    // Stop before NPCs whenever a human hero or their summoned companion currently owns the turn — in Open Spotlight,
    // or in combat when a hero's initiating attack is awaiting its roll ahead of faster foes (`turnPhase`).
    const up = phaseActor(turn, turnPhase(turn, adventure.spotlight, { scoped }))
    if (up && (isHumanPc(up) || (!isOpenSpotlight(turn, adventure.spotlight) && isHumanOwnedSummon(up, turn.characters as TurnCharacter[])))) {
      console.log("[LLM DM] Turn waits on a human hero or their summon before NPCs act:", up.name)
      return
    }

    console.log(
      "[LLM DM] Loaded adventure",
      JSON.stringify(
        {
          adventureId: adventure._id.toString(),
          settingId: adventure.settingId,
          planId: adventure.planId,
          title: adventure.title,
        },
        null,
        2
      )
    )

    const { encounterContext, sectionContext, sceneContext, adventureOverview, sectionTitle, sceneTitle, rules, strangers, sameScene, placeOf } = await resolveDmContext(
      adventure.settingId,
      adventure.planId,
      turn.encounterId,
      storyNames(turn.characters),
      adventure.difficulty,
      adventure.partyName,
      adventure.worldState
    )

    console.log(
      "[LLM DM] Resolved encounter context",
      JSON.stringify(
        {
          encounterId: turn.encounterId,
          hasEncounterIntro: !!encounterContext.intro,
          hasEncounterInstructions: !!encounterContext.instructions,
          hasSection: !!sectionContext,
          hasScene: !!sceneContext,
          sectionTitle,
          sceneTitle,
          hasAdventureOverview: !!adventureOverview,
        },
        null,
        2
      )
    )

    const allTurns = await ports.store.getTurns({ adventureId: turn.adventureId })
    let characters = turn.characters as TurnCharacter[]
    const buildOrder = (chars: TurnCharacter[], reactionNpcId?: string) => {
      const ordered = buildNpcInitiativeOrder(chars)
      if (!reactionNpcId) return ordered
      const idx = ordered.findIndex((c) => c.id === reactionNpcId)
      return idx > 0 ? [ordered[idx], ...ordered.slice(0, idx), ...ordered.slice(idx + 1)] : ordered
    }
    // Take a snapshot of the current initiative order, hoisting any active reaction holder first so a dying or pending
    // hero higher in initiative cannot deadlock resuming the reaction.
    let queue = buildOrder(characters, turn.reaction?.npc)
    const initialOrderCount = queue.length

    console.log(`[NPC:${npcRequestId}] Initiative order analysis:`, {
      totalCharacters: characters.length,
      incompleteCharacters: queue.length,
      initiativeOrder: queue.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        initiative: c.initiative,
        hasReplied: c.hasReplied,
        isComplete: c.isComplete,
        healthPercent: c.healthPercent,
        conditions: conditionWords(c),
      })),
    })

    let processedNpcCount = 0
    while (queue.length > 0) {
      const queuedChar = queue.shift()!
      // A way out of the encounter met by what has been done this round ends the round here: those still to act do not,
      // and the round's end takes the way out (./exit-check-service). Asked again only once the story has grown.
      const now = await ports.store.getTurn({ turnId })
      // Refresh from the latest persisted turn so mid-turn seat handoffs (AI <-> human) take effect immediately.
      const char = (now ? (now.characters as TurnCharacter[]).find((c) => c.id === queuedChar.id) : undefined) ?? queuedChar
      if (slotOf(char).phase === "complete") continue
      if (now) scoped = !!ports.locks && isParallelExploration(now, adventure.spotlight)
      if (now && asked.get(turnId) !== now.story.length) {
        asked.set(turnId, now.story.length)
        if (
          await exitMet({
            settingId: adventure.settingId,
            planId: adventure.planId,
            turn: { id: now._id, encounterId: now.encounterId, order: now.order, mode: now.mode, story: now.story, characters: now.characters as TurnCharacter[], focus: now.focus, sceneFacts: now.sceneFacts, judged: now.judged, drift: now.drift },
            worldState: adventure.worldState,
            summary: adventure.adventureSummaryMarkdown,
            playedEncounterIds: allTurns.map((t) => t.encounterId),
            priorTurns: allTurns.map((t) => ({ encounterId: t.encounterId, story: t.story, order: t.order })),
          })
        ) {
          console.log("[LLM DM] A way out is met: the round ends before", char.name)
          const cast = now.characters as TurnCharacter[]
          await ports.store.mergeTurn({
            turnId: now._id,
            patchCharacters: diffCharacters(cast, cast.map((c) => (slotOf(c).phase === "complete" ? c : applySlotEvent(c, { type: "complete" })))),
            ...(now.reaction ? { reaction: null } : {}),
            updatedAt: Date.now(),
          })
          break
        }
      }
      // Skip a hero who is dead or Stable and continue processing NPCs. A dying hero's turn is their Death Saving
      // Throw: an AI companion's is rolled below, and the loop stops on a player's.
      if (char.type === "pc" && isDown(char) && !isDying(char)) {
        console.log("[LLM] Skipping fallen player character:", char.name)
        continue
      }
      // A hero a spell has bound to another (Dominate Person) is played as a companion is, for their master (./ai-pc-turn-service).
      if (isAiControlledPc(char) || playsForMaster(char)) {
        const latest = now ?? turn
        const ai = (latest.characters as TurnCharacter[]).find((c) => c.id === char.id) ?? char
        if (isAiControlledPc(ai) && !playsForMaster(ai)) {
          const prev = allTurns.find((t) => t.order === (latest.order ?? 0) - 1 && t.encounterId === latest.encounterId)
          const lastOwn = (story: readonly StoryBeat[]) => story.map((b) => (b.by.step === "reply" || b.by.step === "roll") && b.by.character === ai.id).lastIndexOf(true)
          const ownHere = lastOwn(latest.story)
          const since = ownHere >= 0 ? latest.story.slice(ownHere + 1) : [...(prev ? prev.story.slice(lastOwn(prev.story) + 1) : []), ...latest.story]
          if (!aiCompanionShouldAct({ companion: ai, turn: latest, storySince: since })) {
            console.log("[LLM] AI companion unaddressed in exploration, staying quiet:", ai.name)
            await ports.store.mergeTurn({
              turnId,
              patchCharacters: [{ id: ai.id, character: applySlotEvent(ai, { type: "complete" }), was: ai }],
              updatedAt: Date.now(),
            })
            continue
          }
        }
        // AI companion: play their turn automatically, then keep walking the
        // initiative order. On failure leave them pending so the client-side
        // ensureNpcProcessed safety net can retry instead of wedging the turn.
        console.log("[LLM] Processing AI companion turn:", char.name)
        const wasCombat = inCombat(latest)
        try {
          await processAiPcTurn({
            turnId,
            characterId: char.id,
            adventure: {
              _id: adventure._id,
              settingId: adventure.settingId,
              planId: adventure.planId,
              knowledge: adventure.knowledge,
              partyName: adventure.partyName,
              worldState: adventure.worldState,
              hazards: adventure.hazards,
              crime: adventure.crime,
              difficulty: adventure.difficulty,
            },
          })
        } catch (error) {
          console.error("[LLM] AI companion turn failed, stopping loop for retry:", char.name, error)
          break
        }
        if (!wasCombat) {
          const afterAi = await ports.store.getTurn({ turnId })
          if (afterAi && inCombat(afterAi)) {
            scoped = false
            queue = buildOrder(afterAi.characters as TurnCharacter[], afterAi.reaction?.npc)
          } else if (afterAi && isOpenSpotlight(afterAi, adventure.spotlight)) {
            // Whoever the companion spoke to answers next, though they had passed on an earlier beat this round.
            const cast = afterAi.characters as TurnCharacter[]
            const owed = reopenNpcs(cast).filter((c) => c.type === "npc" && slotOf(c).phase === "pending" && owedToCompanion(c, afterAi.story, cast))
            if (owed.length) {
              await ports.store.mergeTurn({ turnId, patchCharacters: diffCharacters(cast, owed), updatedAt: Date.now() })
              queue = [...owed, ...queue.filter((c) => !owed.some((o) => o.id === c.id))]
            }
          }
        }
        if (++played >= limit) break
        continue
      }
      if (char.type !== "npc") {
        // In Open Spotlight a hero still to take their beat this round is passed over: the NPCs answer the beats taken.
        if (now && isOpenSpotlight(now, adventure.spotlight) && isHumanPc(char) && slotOf(char).phase === "pending") continue
        console.log("[LLM] Stopping at player character:", char.name)
        break // Process NPCs in order, then stop
      }
      const latestTurn = now ?? turn
      const latestChars = latestTurn.characters as TurnCharacter[]
      if (isHumanOwnedSummon(char, latestChars)) {
        if (!isOpenSpotlight(latestTurn, adventure.spotlight)) {
          console.log("[LLM] Stopping at human-owned summon for player command:", char.name)
          break
        }
        // In Open Spotlight exploration, an uncommanded familiar/summon stays quietly beside its owner rather than
        // being auto-played by the NPC LLM or blocking the round.
        await ports.store.mergeTurn({ turnId, patchCharacters: [{ id: char.id, character: applySlotEvent(char, { type: "complete" }), was: char }], updatedAt: Date.now() })
        continue
      }

      // Read from the turn as it now stands: another beat's answer may have offered a reaction since the loop began.
      if (scoped && (now ?? turn).reaction?.npc !== char.id) {
        const latest = now ?? turn
        const heroesOut = (latest.characters as TurnCharacter[]).some((c) => isHumanPc(c) && slotOf(c).phase !== "complete" && takesTurn(c))
        if (heroesOut) continue
        const proactive = "proactive" in char && !!char.proactive && !latest.story.some((b) => b.by.step === "npc" && b.by.character === char.id)
        if (!proactive && !owedToCompanion(char, latest.story, latest.characters as TurnCharacter[])) {
          await ports.store.mergeTurn({ turnId, patchCharacters: [{ id: char.id, character: applySlotEvent(char, { type: "complete" }), was: char }], updatedAt: Date.now() })
          continue
        }
      }

      console.log(`[LLM] Processing NPC ${processedNpcCount + 1}:`, char.name)

      // Always reload the latest turn state before processing each NPC
      // as previous NPC actions in the same turn might have updated it.
      const currentTurnState = await ports.store.getTurn({ turnId })
      if (!currentTurnState) {
        console.warn("[LLM DM] Could not reload turn state, stopping NPC processing for this turn.")
        break
      }
      turn = currentTurnState // Update local turn variable
      characters = turn.characters as TurnCharacter[] // Update local characters variable

      console.log(
        "[LLM DM] Reloaded turn state",
        JSON.stringify(
          {
            turnId: turn._id.toString(),
            beats: turn.story.length,
            characterCount: characters.length,
            updatedCharacters: characters.map((c) => ({
              id: c.id,
              name: c.name,
              type: c.type,
              hasReplied: c.hasReplied,
              isComplete: c.isComplete,
              healthPercent: c.healthPercent,
            })),
          },
          null,
          2
        )
      )

      const npc = characters.find((c) => c.id === char.id && c.type === "npc" && slotOf(c).phase === "pending" && !c.hasReplied && takesTurn(c) && !hasFled(c))
      if (!npc) {
        if (turn.reaction?.npc === char.id) {
          await ports.store.mergeTurn({ turnId: turn._id, reaction: null, updatedAt: Date.now() })
        }
        console.log(
          "[LLM DM] NPC already processed or no longer eligible",
          JSON.stringify(
            {
              npcId: char.id,
              npcName: char.name,
              hasReplied: characters.find((c) => c.id === char.id)?.hasReplied,
              isComplete: characters.find((c) => c.id === char.id)?.isComplete,
            },
            null,
            2
          )
        )
        continue // NPC already processed or no longer eligible
      }

      // A reaction offered to a hero in the middle of this NPC's turn. The round waits for the player's answer until
      // the offer runs out, and then the hero's standing order answers. With the answer in, the NPC's turn is played
      // again from its start with the same reading and dice, and goes on past the offer.
      const waiting = turn.reaction?.npc === npc.id ? turn.reaction : undefined
      const waitingPhase = reactionPhaseOf(waiting, Date.now())
      if (waitingPhase === "offered") {
        console.log("[LLM DM] Waiting on a reaction:", waiting?.text)
        break
      }
      const reactor = waiting && characters.find((c) => c.id === waiting.offer.to)
      const resume =
        waiting &&
        ({
          ...waiting.resume,
          answers: [...waiting.resume.answers, waitingPhase === "answered" ? (waiting.answer as boolean) : ordered(reactor?.standingOrders, waiting.offer.id, waiting.offer.matters)],
        })

      // Since the NPC's last turn: the rest of the scene's last round (including same-set transitions), then this one.
      // In Open Spotlight an NPC may answer several heroes' beats in one round, so a turn of its own this round starts
      // the count again.
      const belongs = sameScene ?? ((id: string) => id === turn!.encounterId)
      const prev = allTurns.find((t) => t.order === (turn!.order ?? 0) - 1 && belongs(t.encounterId))
      const lastOwn = (story: readonly StoryBeat[]) => story.map((b) => isNpcOwnBeat(b, npc.id)).lastIndexOf(true)
      const ownHere = lastOwn(turn.story)
      const since = ownHere >= 0 ? turn.story.slice(ownHere + 1) : [...(prev ? prev.story.slice(lastOwn(prev.story) + 1) : []), ...turn.story]
      // The beats this answer is for: in Open Spotlight, the current hero beat plus any NPC answers already given to it.
      const open = isOpenSpotlight(turn, adventure.spotlight)
      const beat = open ? currentOpenBeat(turn.story, characters) : turn.story
      const unseen = actingUnseenByNpc(beat, npc, characters)
      if (
        !resume &&
        !(open && owedToCompanion(npc, turn.story, characters)) &&
        !npcShouldAct({
          npc,
          turn: { ...turn, story: beat },
          storySince: open ? beat : since,
          hadTurn: (id) => npcHadTurn(allTurns, turn!, id),
          spokeThisRound: (id) => turn!.story.some((b) => isNpcOwnBeat(b, id)),
          actingHiddenFromNpc: unseen,
        })
      ) {
        console.log("[LLM DM] NPC reactive/unaddressed, skipping:", npc.name)
        await ports.store.mergeTurn({ turnId: turn._id, patchCharacters: [{ id: npc.id, character: applySlotEvent(npc, { type: "complete" }), was: npc }], updatedAt: Date.now() })
        continue
      }

      console.log(
        "[LLM DM] Calling processNpcTurnWithLLM",
        JSON.stringify(
          {
            npcId: npc.id,
            npcName: npc.name,
            hasEncounterContext: !!encounterContext.intro || !!encounterContext.instructions,
            hasSectionContext: !!sectionContext,
            hasSceneContext: !!sceneContext,
            hasAdventureOverview: !!adventureOverview,
          },
          null,
          2
        )
      )

      // Pass new context fields to processNpcTurnWithLLM. On failure leave the
      // NPC pending and stop; the client-side safety net retries.
      let result: Awaited<ReturnType<typeof processNpcTurnWithLLM>>
      try {
        result = await processNpcTurnWithLLM({
          // A Legendary creature regains its Legendary Action uses as its turn begins (../sheet/legendary-actions).
          turn: { ...turn, id: turn._id, characters: characters.map((c) => (c.id === npc.id ? withLegendaryActionsRegained(c) : c)) },
          npcId: npc.id,
          encounterContext,
          sectionContext,
          sceneContext,
          adventureOverview,
          knowledge: adventure.knowledge,
          strangers,
          ...npcSceneSoFar(allTurns, turn, npc, characters, { sameScene, placeOf }),
          worldState: adventure.worldState,
          rules,
          resume,
        })
      } catch (error) {
        if (error instanceof ReactionPending) {
          // The turn has written nothing. The offer is kept on the turn for the player to see and answer.
          console.log("[LLM DM] A reaction is offered, the round waits:", error.text)
          await ports.store.mergeTurn({
            turnId: turn._id,
            actor: npc.id,
            reaction: {
              status: "offered" as const,
              offer: error.offer,
              text: error.text,
              expiresAt: Date.now() + REACTION_WAIT,
              npc: npc.id,
              resume: { action: error.resume.action, reading: error.resume.reading, dice: error.resume.dice, answers: error.resume.answers },
            },
            updatedAt: Date.now(),
          })
          break
        }
        console.error("[LLM] NPC turn failed, stopping loop for retry:", npc.name, error)
        break
      }

      console.log(
        "[LLM DM] processNpcTurnWithLLM completed",
        JSON.stringify(
          {
            actionSummary: result.actionSummary,
            beatsToAppend: result.beatsToAppend.length,
            updatedCharacterCount: result.updatedCharacters.length,
            hasRollInfo: !!result.rollInfo,
            effectCount: result.effects?.length || 0,
          },
          null,
          2
        )
      )

      // The NPC's turn is over: a Legendary creature may act on it, told after the turn's own story (../sheet/legendary-actions).
      const fresh = withoutSaidAgain(result.beatsToAppend, saidBefore(allTurns, turn, sameScene))
      const sitter = turn.encounterId === CROSSING && npc.id === BORINA ? readingFor(turn.story) : undefined
      const freshBeats = sitter ? deliverReading(sitter, fresh) : fresh
      const ended = result.updatedCharacters.map(afterHarm)
      const legendary = ended.some((character) => legendaryActionsOf(character))
        ? legendaryAfterTurn({ characters: ended, endedId: npc.id, floor: await floorOf(ports.content, turn), rules: { playerDeath: rules?.playerDeath } })
        : { characters: ended, beats: [] }
      const startedCombat =
        !inCombat(turn) && (hadCombatBeat(freshBeats) || harmedOther(characters, legendary.characters, npc.id))
          ? enterCombat(
              legendary.characters,
              (c, ctx) => rollInitiative(c, rollD20(), rollD20(), ctx),
              npc.id,
              { surprised: surprisedByAmbush(legendary.characters, npc.id) }
            )
          : undefined

      console.log(
        `[NPC:${npcRequestId}] Updating turn in database`,
        JSON.stringify(
          {
            turnId: turn._id.toString(),
            beats: turn.story.length + freshBeats.length + legendary.beats.length,
            updatedCharacterCount: result.updatedCharacters.length,
          },
          null,
          2
        )
      )

      // Merged, never written whole: the NPC thought for many seconds, and players may have moved gear, joined or
      // answered meanwhile. A turn another run of the round has already played is left as it told it.
      const saved = await ports.store.mergeTurn({
        turnId: turn._id,
        actor: npc.id,
        appendStory: [...freshBeats, ...legendary.beats],
        patchCharacters: diffCharacters(characters, startedCombat?.characters ?? legendary.characters),
        ...(startedCombat ? { mode: startedCombat.mode } : {}),
        // The reaction the turn waited on is answered and done.
        ...(resume ? { reaction: null } : {}),
        updatedAt: Date.now(),
      })
      const cast = saved.characters as TurnCharacter[]
      if (adventure.difficulty === "honour" && !adventure.honour?.failed && isPartyWiped(cast)) {
        const failedHonour = recordHonourWipe(adventure.difficulty, adventure.honour, { encounterId: turn.encounterId, turnOrder: turn.order })
        if (failedHonour) {
          adventure.honour = failedHonour
          await ports.store.patchAdventure({ adventureId: adventure._id, patch: { honour: failedHonour, updatedAt: Date.now() } })
        }
      }

      if (startedCombat) {
        scoped = false
        queue = buildOrder(cast)
      }

      processedNpcCount++
      console.log(
        `[LLM DM] Completed processing NPC ${processedNpcCount}`,
        JSON.stringify(
          {
            npcName: npc.name,
            npcId: npc.id,
            processedNpcCount,
            remainingInQueue: queue.filter((c) => c.type === "npc").length,
          },
          null,
          2
        )
      )
      // A fallen NPC's turn only tells its fall, so it does not use up the call.
      if (!isDown(npc) && ++played >= limit) break
    }

    // After processing NPCs, mark all dead characters as complete
    const finalTurnState = await ports.store.getTurn({ turnId })
    if (finalTurnState) {
      const deadCharacterCompletion = buildDeadCharacterCompletion({
        characters: finalTurnState.characters as TurnCharacter[],
      })

      const orphanReaction =
        finalTurnState.reaction &&
        (() => {
          const holder = (finalTurnState.characters as TurnCharacter[]).find((c) => c.id === finalTurnState.reaction?.npc)
          return !holder || slotOf(holder).phase === "complete" || !takesTurn(holder)
        })()

      if (deadCharacterCompletion.hasChanges || orphanReaction) {
        if (deadCharacterCompletion.hasChanges) {
          console.log(
            `[NPC:${npcRequestId}] Marking ${deadCharacterCompletion.deadCharacters.length} dead character(s) as complete:`,
            deadCharacterCompletion.deadCharacters.map((character) => character.name)
          )
        }

        await ports.store.mergeTurn({
          turnId: finalTurnState._id,
          patchCharacters: diffCharacters(finalTurnState.characters as TurnCharacter[], deadCharacterCompletion.updatedCharacters),
          ...(orphanReaction ? { reaction: null } : {}),
          updatedAt: Date.now(),
        })
      }
    }

    console.log(`[NPC:${npcRequestId}] NPC turns processing completed:`, {
      processed: processedNpcCount,
      total: initialOrderCount,
    })
  }
  return { processNpcTurnWithLLM, processNpcTurnsAfterCurrent, processScopedNpcAnswer, scopedNpcsFor }
}
