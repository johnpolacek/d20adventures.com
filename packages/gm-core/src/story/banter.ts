import { isHidden } from "../sheet/conditions"
import { modeOf } from "../sheet/encounter-mode"
import type { TurnCharacter } from "../types/adventure"
import { hasFled, isDead, isDown } from "../utils/turn-actors"
import type { StoryBeat } from "./beats"
import { type BanterHistoryEntry, normalizeWorldState, type WorldState } from "./world-state"

/** Minimum turns between unprompted party banter exchanges across encounters. */
export const BANTER_COOLDOWN_TURNS = 3
export const MAX_BANTER_HISTORY = 24
export const MAX_BANTER_BEATS = 4
/** Maximum distance (in feet) between positioned characters for casual quiet party banter. */
export const BANTER_MAX_DISTANCE_FEET = 20

export type BanterMode = "dialogue" | "aside"

export type BanterPlan = {
  mode: BanterMode
  /** Canonical IDs of the AI party members or recruited companions allowed to speak/act. Never includes human PCs. */
  speakerIds: string[]
  /** Present human-controlled hero IDs (never spoken for; in `aside` mode, the first is addressed). */
  humanWitnessIds: string[]
  targetHumanId?: string
  encounterId: string
  turnOrder: number
}

export type BanterEligibleTurn = {
  _id?: string
  order: number
  encounterId: string
  mode?: "exploration" | "combat"
  isFinalEncounter?: boolean
  reaction?: unknown
  story: readonly StoryBeat[]
  characters: readonly TurnCharacter[]
}

const isPresentAwake = (c: TurnCharacter): boolean => !isDead(c) && !isDown(c) && !hasFled(c) && !isHidden(c) && !(c as TurnCharacter & { silent?: boolean }).silent

/** Whether `c` is an AI party member or active recruited companion who may speak unprompted. Never true for human PCs. */
export function isBanterEligibleSpeaker(c: TurnCharacter, worldState?: Partial<WorldState>): boolean {
  if (!isPresentAwake(c)) return false
  if (c.type === "pc") return c.controlledBy === "ai"
  if (c.type === "npc") {
    const rec = worldState?.companions?.[c.id]
    return Boolean(rec?.active && !rec.departed)
  }
  return false
}

/** Whether `c` is a human-controlled player character (strictly forbidden from being spoken or acted for in banter). */
export function isHumanControlledPc(c: TurnCharacter): boolean {
  return c.type === "pc" && c.controlledBy !== "ai"
}

function withinBanterRange(a: TurnCharacter, b: TurnCharacter): boolean {
  if (!a.position || !b.position) return true
  return Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y) <= BANTER_MAX_DISTANCE_FEET
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function pickBanterPair(eligible: readonly TurnCharacter[], history: readonly BanterHistoryEntry[]): [TurnCharacter, TurnCharacter] | null {
  const lastSeen = new Map<string, number>()
  history.forEach((entry, idx) => {
    if (entry.speakers.length >= 2) {
      lastSeen.set(pairKey(entry.speakers[0], entry.speakers[1]), idx + 1)
    }
  })
  let best: [TurnCharacter, TurnCharacter] | null = null
  let bestScore = Infinity
  for (let i = 0; i < eligible.length; i++) {
    for (let j = i + 1; j < eligible.length; j++) {
      if (!withinBanterRange(eligible[i], eligible[j])) continue
      const score = lastSeen.get(pairKey(eligible[i].id, eligible[j].id)) ?? 0
      if (score < bestScore) {
        bestScore = score
        best = [eligible[i], eligible[j]]
      }
    }
  }
  return best
}

/**
 * Pure deterministic planner for unprompted party banter.
 *
 * Returns a `BanterPlan` when:
 * - The turn is in `exploration` mode (never in combat, never on an ending/final scene, never while a reaction or roll is pending)
 * - No banter and no player reply/roll has occurred yet on this turn
 * - The turn opened on an encounter intro (or `allowMidEncounter` is set)
 * - Cooldown and per-encounter uniqueness against `worldState.banterHistory` are satisfied
 * - At least 2 AI/recruited companions are present (`dialogue`), OR 1 AI/recruited companion + ≥1 human PC (`aside`)
 *
 * Strictly guarantees human-controlled PCs are never placed in `speakerIds`.
 */
export function planPartyBanter(args: {
  turn: BanterEligibleTurn
  worldState?: Partial<WorldState>
  isEnding?: boolean
  hasPendingRoll?: boolean
  allowMidEncounter?: boolean
  cooldownTurns?: number
}): BanterPlan | null {
  const { turn, worldState, isEnding, hasPendingRoll, allowMidEncounter = false, cooldownTurns = BANTER_COOLDOWN_TURNS } = args
  if (isEnding || turn.isFinalEncounter) return null
  if (modeOf(turn) !== "exploration") return null
  if (turn.reaction || hasPendingRoll) return null
  if (turn.characters.some((c) => c.rollRequired != null && typeof c.rollResult !== "number")) return null
  if (turn.story.some((b) => b.by.step === "banter")) return null
  if (turn.story.some((b) => b.by.step === "reply" || b.by.step === "roll")) return null
  if (!allowMidEncounter && !turn.story.some((b) => b.by.step === "intro")) return null

  const history = worldState?.banterHistory ?? []
  if (history.some((entry) => entry.encounterId === turn.encounterId)) return null
  const last = history[history.length - 1]
  if (last && turn.order - last.turnOrder < cooldownTurns) return null

  const eligible = turn.characters.filter((c) => isBanterEligibleSpeaker(c, worldState))
  const humanWitnesses = turn.characters.filter((c) => isHumanControlledPc(c) && isPresentAwake(c))
  const humanWitnessIds = humanWitnesses.map((c) => c.id)

  if (eligible.length >= 2) {
    const pair = pickBanterPair(eligible, history)
    if (pair) {
      const [a, b] = pair
      return {
        mode: "dialogue",
        speakerIds: [a.id, b.id],
        humanWitnessIds,
        encounterId: turn.encounterId,
        turnOrder: turn.order,
      }
    }
  }
  if (eligible.length >= 1 && humanWitnesses.length >= 1) {
    for (const speaker of eligible) {
      const witness = humanWitnesses.find((h) => withinBanterRange(speaker, h))
      if (witness) {
        return {
          mode: "aside",
          speakerIds: [speaker.id],
          humanWitnessIds,
          targetHumanId: witness.id,
          encounterId: turn.encounterId,
          turnOrder: turn.order,
        }
      }
    }
  }
  return null
}

/**
 * Belt-and-suspenders filter on cleaned banter beats:
 * - Keeps ONLY `action` and `line` beats attributed to `allowedSpeakerIds`
 * - Strictly rejects any beat whose `actor` or `speaker` is a human-controlled PC
 * - Requires at least one spoken `line` beat and caps total beats to `MAX_BANTER_BEATS`
 */
export function filterBanterBeats(
  beats: readonly StoryBeat[],
  allowedSpeakerIds: ReadonlySet<string>,
  humanPcIds: ReadonlySet<string>
): StoryBeat[] {
  const kept: StoryBeat[] = []
  for (const beat of beats) {
    if (kept.length >= MAX_BANTER_BEATS) break
    if (beat.kind === "line") {
      if (humanPcIds.has(beat.speaker) || !allowedSpeakerIds.has(beat.speaker)) continue
      kept.push(beat)
    } else if (beat.kind === "action") {
      if (humanPcIds.has(beat.actor) || !allowedSpeakerIds.has(beat.actor)) continue
      kept.push(beat)
    }
  }
  if (!kept.some((b) => b.kind === "line")) return []
  return kept
}

/** Immutably record a completed party banter exchange in `worldState.banterHistory`. */
export function recordBanter(worldState: Partial<WorldState> | undefined, entry: BanterHistoryEntry): WorldState {
  const base = normalizeWorldState(worldState)
  const next = [...(base.banterHistory ?? []), { ...entry, speakers: [...entry.speakers] }].slice(-MAX_BANTER_HISTORY)
  return {
    ...base,
    banterHistory: next,
  }
}
