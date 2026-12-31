import type { DifficultyMode, HonourState } from "./sheet/difficulty"
import type { Focus } from "./sheet/focus"
import type { z } from "zod"
import type { ActiveHotspot, EncounterMode, SpotlightMode } from "./sheet/encounter-mode"
import type { HazardRuntimeState } from "./sheet/hazards-state"
import type { Misplaced } from "./sheet/misplaced"
import type { MerchantRuntimeState, PartyPack } from "./sheet/party-pack"
import type { EncounterFloor } from "./sheet/placement"
import type { ReactionGuardResult } from "./sheet/reaction-state"
import type { PendingReaction } from "./sheet/reactions"
import type { Sheet } from "./sheet/sheet"
import type { AdventureClock } from "./sheet/time"
import type { WorldObjectsState } from "./sheet/world-objects"
import type { StoryBeat, StoryBy } from "./story/beats"
import type { CrimeRuntimeState } from "./story/crime-state"
import type { GearRead } from "./story/gear-commit"
import type { TurnMerge } from "./story/merge-turn"
import type { StoryCleanStats, StoryPlace } from "./story/clean"
import type { KnownFact } from "./story/knowledge"
import type { Drift } from "./sheet/drift"
import type { JudgedAnswers } from "./story/judged"
import type { SceneFact } from "./story/scene-state"
import type { SplitPartyState } from "./story/split-party"
import type { WorldState } from "./story/world-state"
import type { TurnCharacter } from "./types/adventure"
import type { AdventurePlan } from "./types/adventure-plan"
import type { RollRequirement } from "./validations/roll-requirement-schema"
import type { AdventurePatch } from "./wiki-adventures/adventure-patch"
import type { RuntimeArtifacts } from "./wiki-adventures/types"

export type Usage = { inputTokens?: number; outputTokens?: number; totalTokens?: number }
// `viewer` is the one character a prompt plays, when it plays one: an NPC or an AI hero. A host that adds saved state to
// prompts adds only what that character knows.
export type Prompt = { prompt: string; system?: string; viewer?: string }
export type ObjectResult<T extends z.ZodTypeAny> = { object: z.infer<T>; usage?: Usage; [key: string]: unknown }

/** Providers own transport, retries, output cleanup, and usage accounting. */
export interface Llm {
  generateObject<T extends z.ZodTypeAny>(args: Prompt & { schema: T }): Promise<ObjectResult<T>>
  generateText(args: Prompt): Promise<{ text: string; usage?: Usage }>
}

export type DecisionQuestion =
  | { type: "noul"; instructions: string }
  | { type: "choice"; instructions: string; criteria: Record<string, string> }
  | { type: "score"; instructions: string; criteria: string[] }

export type DecisionAnswer =
  | { type: "noul"; noul: number; confidence: number }
  | { type: "choice"; choice: string; probabilities: Record<string, number>; confidence: number }
  | { type: "score"; score: number; probabilities?: number[]; confidence: number }

/** Fast single-forward-pass decision model for closed-set choices and yes/no checks (zero output tokens). */
export interface Decider {
  decide<Q extends Record<string, DecisionQuestion>>(args: {
    input: string
    questions: Q
  }): Promise<{ answers: { [K in keyof Q]: DecisionAnswer }; usage?: Usage }>
}

export interface Billing {
  // Throws when the player has nothing left to pay with, so no model is asked for an answer they could not be given.
  assertFunds?(): Promise<void>
  chargeUsage(totalTokens: number, transactionType: "usage_generate_object" | "usage_generate_text", context: string): Promise<void>
}

export type TurnRecord = {
  _id: string
  adventureId: string
  encounterId: string
  title: string
  // The turn as labelled beats, in order.
  story: StoryBeat[]
  characters: TurnCharacter[]
  order: number
  // Time on the previous turn, before this turn's travel, rest or recovery.
  previousClockSeconds?: number
  mode?: EncounterMode
  hotspots?: ActiveHotspot[]
  isFinalEncounter?: boolean
  // A reaction offered to a player's hero in the middle of an NPC's turn, while the round waits for the answer.
  reaction?: PendingReaction
  // A major plot point drawing the whole party in, and who it has pulled in (../sheet/focus).
  focus?: Focus
  // Encounter-scoped publicly settled acts, postures, cues and escalations (./story/scene-state).
  roomChanges?: string[]
  sceneFacts?: SceneFact[]
  // How far the bank has gone by since the encounter's boat cast off (./sheet/drift).
  drift?: Drift
  // What the judge has settled in this scene, by question (./story/judged). Never sent to a player's screen.
  judged?: JudgedAnswers
  updatedAt?: number
}

export type AdventureRecord = {
  _id: string
  title: string
  status?: "waitingForPlayers" | "active" | "completed"
  endedAt?: number
  settingId: string
  planId: string
  ownerId: string
  playerIds: string[]
  runType?: "campaign" | "practice"
  // Exploration turn style for hosted multiplayer: "open" (default Open Spotlight) or "order" (fixed party order).
  spotlight?: SpotlightMode
  // What each character knows: see story/knowledge.ts.
  knowledge?: KnownFact[]
  // Engine-owned deterministic world state (dead NPCs, declared flags, factions, NPC attitudes): see story/world-state.ts.
  worldState?: WorldState
  partyName?: string
  // Shared party purse, spare gear, and overflow magic items kept per adventure: see sheet/party-pack.ts.
  partyPack?: PartyPack
  // Per-adventure merchant stock, buyback, and haggle state keyed by merchant id: see sheet/party-pack.ts.
  merchants?: Record<string, MerchantRuntimeState>
  // Per-adventure locks, traps, hidden secrets, and stolen pocket state: see sheet/hazards-state.ts.
  hazards?: HazardRuntimeState
  // Per-adventure witness alerts, fines, and watchhouse jail state: see story/crime-state.ts.
  crime?: CrimeRuntimeState
  // Elapsed adventure time and SRD cooldown/duration timers: see sheet/time.ts.
  clock?: AdventureClock
  // Persistent interactive world objects, containers, structures, floor wards, and utility tokens: see sheet/world-objects.ts.
  worldObjects?: WorldObjectsState
  // Per-hero active encounter membership and isolated active scenes for split-party play: see story/split-party.ts.
  splitParty?: SplitPartyState
  // The paragraphs that show created heroes in the start encounter's intro, by hero id: see story/authored.ts.
  arrivals?: Record<string, string>
  // Active difficulty mode (default "balanced") and permanent Honour Mode state: see sheet/difficulty.ts.
  difficulty?: DifficultyMode
  honour?: HonourState
  // Open story threads carried forward across scenes and adventures.
  openThreads?: Array<{ id: string; title?: string; text?: string }>
  // Cumulative one-sentence-per-round adventure summary.
  adventureSummaryMarkdown?: string
}

export type NewTurn = {
  adventureId: string
  encounterId: string
  title: string
  story: StoryBeat[]
  characters: TurnCharacter[]
  order: number
  mode?: EncounterMode
  hotspots?: ActiveHotspot[]
  isFinalEncounter?: boolean
  // The focus moment the turn opens on (./sheet/focus), written with it.
  focus?: Focus
  // Encounter-scoped publicly settled scene facts carried into this turn (./story/scene-state).
  sceneFacts?: SceneFact[]
  // How far the bank has gone by since the encounter's boat cast off (./sheet/drift).
  drift?: Drift
  // What the judge has settled in this scene, by question (./story/judged). Never sent to a player's screen.
  judged?: JudgedAnswers
}

export type WikiTurnCommit = Omit<NewTurn, "encounterId"> & {
  expectedCurrentTurnId: string
  expectedCurrentEncounterId: string
  expectedContentHash?: string
  currentContentVersion?: string
  currentVersionId?: string
  nextEncounterId: string
  adventurePatch?: AdventurePatch
  transition?: AdventurePatch["transition"]
  generatedBy?: { model?: string; promptVersion?: string; contextHash?: string }
  // What characters learned in the round, new facts or more knowers of listed ones, to merge into the adventure's.
  knowledge?: KnownFact[]
  // Updated deterministic world state to merge into the adventure's.
  worldState?: WorldState
  partyName?: string
  // Updated shared Party Pack (overflow loot & party coin) to store on the adventure.
  partyPack?: PartyPack
  // Updated lock/trap/secret/stolen state to store on the adventure.
  hazards?: HazardRuntimeState
  // Updated crime/witness/jail state to store on the adventure.
  crime?: CrimeRuntimeState
  // Updated elapsed adventure clock to store on the adventure.
  clock?: AdventureClock
  // Updated persistent world objects/containers/wards state to store on the adventure.
  worldObjects?: WorldObjectsState
  // Updated per-hero split-party encounter & scene state.
  splitParty?: SplitPartyState
}

/** Atomic commit and duplicate/stale-write protection belong to the store. */
export interface Store {
  getTurn(args: { turnId: string }): Promise<TurnRecord | null>
  getAdventure(args: { adventureId: string }): Promise<AdventureRecord | null>
  getTurns(args: { adventureId: string }): Promise<TurnRecord[]>
  getTurnByOrder(args: { adventureId: string; order: number }): Promise<TurnRecord | null>
  // `story` holds the reply's beats, the player's own words first, to add to the turn's story.
  submitReply(args: { turnId: string; characterId: string; story: StoryBeat[]; rollRequirement?: RollRequirement }): Promise<unknown>
  // `reaction` sets the reaction the round waits on, and null clears it.
  updateTurn(args: { turnId: string; patch: { story?: StoryBeat[]; characters?: TurnCharacter[]; mode?: EncounterMode; updatedAt?: number; reaction?: PendingReaction | null; focus?: Focus | null } }): Promise<unknown>
  // Merges one beat's changes into the turn in one step: beats appended, only the characters named replaced, combat
  // started but never ended, and the focus moment set or a hero pulled in. Parallel exploration writes through this
  // alone, so two heroes' beats never drop each other's (story/merge-turn.ts). Returns the turn as merged.
  mergeTurn(args: { turnId: string } & TurnMerge<StoryBeat, TurnCharacter, PendingReaction>): Promise<TurnRecord>
  // Keeps a player's answer to the reaction offered to their hero, in one step with the check that it is still theirs to
  // answer (sheet/reaction-state.ts). Refused, nothing is saved.
  answerReaction(args: { turnId: string; characterId: string; take: boolean }): Promise<ReactionGuardResult>
  patchAdventure(args: {
    adventureId: string
    patch: {
      currentTurnId?: string
      currentEncounterId?: string
      endedAt?: number
      updatedAt?: number
      status?: "waitingForPlayers" | "active" | "completed"
      partyPack?: PartyPack
      merchants?: Record<string, MerchantRuntimeState>
      hazards?: HazardRuntimeState
      crime?: CrimeRuntimeState
      clock?: AdventureClock
      worldObjects?: WorldObjectsState
      splitParty?: SplitPartyState
      worldState?: WorldState
      honour?: HonourState
    }
  }): Promise<unknown>
  // Saves gear and coin that changed hands in one step: the heroes, the story's beat, and the adventure's Party Pack,
  // merchants and crime. `expected` is what the change was worked out from. Returns false, with nothing saved, when any
  // of it has changed since (story/gear-commit.ts).
  commitGear(args: {
    adventureId: string
    turnId: string
    patchCharacters: { id: string; character: TurnCharacter }[]
    appendStory?: StoryBeat[]
    partyPack?: PartyPack
    merchants?: Record<string, MerchantRuntimeState>
    crime?: CrimeRuntimeState
    expected: GearRead
  }): Promise<boolean>
  // A hero's rules sheet as a level left it, kept as the hero's own so the next adventure starts from it.
  keepHero(args: { adventureId: string; characterId: string; sheet: Sheet }): Promise<unknown>
  createTurn(args: NewTurn): Promise<string>
  commitWikiTurnAdvance(args: WikiTurnCommit): Promise<{ turnId: string; adventureId: string }>
  createAdventureWithFirstTurn(args: {
    planId: string
    settingId: string
    ownerId: string
    playerIds: string[]
    title: string
    startedAt: number
    playerInput: string
    turn: Omit<NewTurn, "adventureId" | "isFinalEncounter">
    rollRequirement?: RollRequirement
  }): Promise<{ adventureId: string; turnId: string }>
}

export interface Content {
  isWikiAdventure(settingId: string, planId: string): boolean
  loadWikiRuntime(
    settingId: string,
    planId: string
  ): Promise<{
    definition: { promptSlug: string }
    artifacts: RuntimeArtifacts
    contentRef: { source: "published"; settingId: string; planId: string; contentVersion: string; contentHash: string; versionId: string; schemaVersion: "1" }
  }>
  loadPlan(settingId: string, planId: string): Promise<AdventurePlan>
  loadLegacyPlan(settingId: string, planId: string): Promise<AdventurePlan | null>
  // What the game master is told of where the scene is: the engine's own words for where everyone stands, `staging`,
  // with whatever the host knows of the place around it, such as the city map.
  spatialContext(settingId: string, planId: string, encounterId: string, staging: string | undefined): Promise<string | undefined>
  // The encounter's floor, in feet: its solid things, doorways and named places, and where its staging puts the cast.
  // An encounter with no floor plan has none, and its characters have no positions.
  floor?(encounterId: string): Promise<EncounterFloor | undefined>
  // The named places of the encounter's 3D set, which the GM may point the camera at and walk characters to.
  places?(encounterId: string): Promise<StoryPlace[] | undefined>
  // The premise as one hero knows it, when the plan's own holds more than that hero should, such as the story so far.
  heroPremise?(settingId: string, planId: string, heroId: string): Promise<string | undefined>
}

export interface Narration {
  afterTurn(turnId: string): void
}

/**
 * How a host runs heroes' beats side by side in parallel exploration (../plans/parallel-exploration.md). Given, the
 * core takes each beat in phases: the model is asked holding nothing, the beat's targets are then held while it is
 * written and answered, and every write is made inside the turn's commit, which never waits on the model.
 */
export interface TurnLocks {
  /** Runs `fn` alone among the turn's commits. `fn` reads and writes the store, and never asks the model. */
  commit<T>(turnId: string, fn: () => Promise<T>): Promise<T>
  /** Holds every key at once, once none is held by another, first come first served. Resolves to the release. */
  acquire(keys: readonly string[]): Promise<() => void>
  /** Whether another beat holds `key` just now. */
  held(key: string): boolean
}

export interface GmMeter {
  storyClean?(stats: StoryCleanStats, by: StoryBy): void
  /** Whom an action left standing where no one should (./sheet/misplaced). The host reads it after each action. */
  misplaced?(spots: readonly Misplaced[], at: { turnId: string; order: number; encounterId: string }): void
}

/** Each game runtime owns its ports. There is no process-wide provider state. */
export interface GmPorts {
  llm: Llm
  store: Store
  content: Content
  narration: Narration
  identity(): Promise<string | null>
  sleep?(ms: number): Promise<void>
  // How many NPC and AI hero turns one call plays. Unset, a call plays every one up to the next player, and a player's
  // reply or roll plays the turns after it. With a number, those turns wait for their own calls, so each can be read
  // as soon as it is written instead of after the whole run.
  npcTurnsPerCall?: number
  // A host that runs parallel exploration's beats side by side. Unset, every beat plays in one lane as before.
  locks?: TurnLocks
  // Optional eval/runtime telemetry. Existing adapters omit it.
  meter?: GmMeter
  // Optional fast single-pass decision model (`exitMet`, routine `readAction` fast-path). Omitted, every call uses `llm`.
  decider?: Decider
}
