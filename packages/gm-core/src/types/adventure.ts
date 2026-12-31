import type { DifficultyMode, HonourState } from "../sheet/difficulty"
import type { Focus } from "../sheet/focus"
import type { ActiveHotspot, EncounterMode, SpotlightMode } from "../sheet/encounter-mode"
import type { HazardRuntimeState } from "../sheet/hazards-state"
import type { MerchantRuntimeState, PartyPack } from "../sheet/party-pack"
import type { PendingReaction } from "../sheet/reactions"
import type { AdventureClock } from "../sheet/time"
import type { WorldObjectsState } from "../sheet/world-objects"
import type { StoryBeat } from "../story/beats"
import type { CrimeRuntimeState } from "../story/crime-state"
import type { Drift } from "../sheet/drift"
import type { JudgedAnswers } from "../story/judged"
import type { SceneFact } from "../story/scene-state"
import type { SplitPartyState } from "../story/split-party"
import type { RollRequirement } from "../validations/roll-requirement-schema"
import type { NPC, PC } from "./character"

export interface Adventure {
  id: string
  title: string
  adventurePlanId: string
  settingId: string
  ownerId?: string
  runType?: "campaign" | "practice"
  parentAdventureId?: string
  parentTurnId?: string
  status?: "waitingForPlayers" | "active" | "completed"
  spotlight?: SpotlightMode
  party: PC[]
  turns: Turn[]
  startedAt: string
  endedAt?: string
  pausedAt?: string
  players?: { characterId: string; userId: string; controlledBy?: "ai" }[]
  // Auto-narration toggle for initial render; live pause detail arrives via
  // the turn-audio manifest (the adventure doc is not a live subscription).
  storyview?: { autoEnabled: boolean }
  partyName?: string
  partyPack?: PartyPack
  merchants?: Record<string, MerchantRuntimeState>
  hazards?: HazardRuntimeState
  crime?: CrimeRuntimeState
  clock?: AdventureClock
  worldObjects?: WorldObjectsState
  splitParty?: SplitPartyState
  difficulty?: DifficultyMode
  honour?: HonourState
}

// A character in play always carries its hit points and their health percent copy (see ../sheet/hit-points).
export type TurnCharacter =
  | (PC & {
      type: "pc"
      initiative: number
      hitPoints: number
      healthPercent: number
      hasReplied?: boolean
      isComplete?: boolean
      rollRequired?: RollRequirement
      rollResult?: number
      actionUsed?: boolean
      bonusActionUsed?: boolean
      movementUsed?: number
    })
  | (NPC & {
      type: "npc"
      initiative: number
      hitPoints: number
      healthPercent: number
      hasReplied?: boolean
      isComplete?: boolean
      rollRequired?: RollRequirement
      rollResult?: number
      actionUsed?: boolean
      bonusActionUsed?: boolean
      movementUsed?: number
    })

export interface Turn {
  id: string
  encounterId: string
  title: string
  story: StoryBeat[]
  characters: TurnCharacter[]
  adventureId: string
  mode?: EncounterMode
  hotspots?: ActiveHotspot[]
  isFinalEncounter?: boolean
  // A reaction offered to a player's hero in the middle of an NPC's turn, while the round waits for the answer. The
  // screens show it without what the engine keeps to play the turn again.
  reaction?: ReactionOffered
  // A major plot point drawing the whole party in, and who it has pulled in (../sheet/focus).
  focus?: Focus
  // Encounter-scoped publicly settled acts, postures, cues and escalations (../story/scene-state).
  sceneFacts?: SceneFact[]
  // How far the bank has gone by since the encounter's boat cast off (../sheet/drift).
  drift?: Drift
  // What the judge has settled in this scene, by question (../story/judged).
  judged?: JudgedAnswers
}

/** A reaction offer as the screens see it (../sheet/reactions `PendingReaction`, without `resume`). */
export type ReactionOffered = Omit<PendingReaction, "resume">

export interface DiceRoll {
  rollType: string
  baseRoll: number
  modifier: string | number
  result: number
  difficulty: number
  character: string
  success: boolean
}
