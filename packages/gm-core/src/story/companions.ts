import { z } from "zod"
import { inCombat, type ModeCharacter } from "../sheet/encounter-mode"
import { addPackEntries, normalizePartyPack, type PackEntryData, type PartyPack, removePackEntryAt } from "../sheet/party-pack"
import { partyRest, restRefused } from "../sheet/rest"
import { advanceRestClock, type AdventureClock, canStartLongRest } from "../sheet/time"
import type { StoryBeat } from "./beats"
import { normalizeWorldState, type WorldState } from "./world-state"

/**
 * Companion Recruitment, Approval, Camp Talks & Cross-Scene NPC Goals (Phase 3.3).
 *
 * House/BG3-inspired companion layer (explicitly kept separate from SRD 5.2.1 core rules).
 * Pure and Convex-safe: zero Next, Clerk, or Convex imports; zero regex on player/model prose.
 */

export const HOUSE_COMPANION_RULE_TAG = "house:companions-approval-camp"

export const APPROVAL_MIN = -100
export const APPROVAL_MAX = 100
export const MAX_APPROVAL_DELTA_PER_TURN = 10
export const APPROVAL_DEPARTURE_THRESHOLD = -75
export const DEFAULT_MAX_ACTIVE_COMPANIONS = 3

export const APPROVAL_BANDS = ["hostile", "wary", "neutral", "warm", "devoted"] as const
export type ApprovalBand = (typeof APPROVAL_BANDS)[number]

export const NPC_GOAL_STATUSES = ["active", "achieved", "failed", "abandoned"] as const
export type NpcGoalStatus = (typeof NPC_GOAL_STATUSES)[number]

export type RecruitedCompanion = {
  id: string
  name: string
  archetype?: string
  race?: string
  statBlock?: string
  joinedAtEncounterId: string
  /** True while traveling in the active party; false while resting at camp. */
  active: boolean
  /** True if the companion permanently left the party (e.g. approval fell to or below -75). */
  departed?: true
  departedReason?: string
  /** Persisted HP carried across encounters and adventures. */
  hitPoints?: number
  maxHitPoints?: number
}

export type CampTalkRecord = {
  companionId: string
  heroId: string
  topic: string
  atEncounterId?: string
  turnOrder?: number
}

export type NpcGoalRecord = {
  npcId: string
  name?: string
  goal: string
  status: NpcGoalStatus
  progress?: string
  updatedAtEncounterId?: string
}

export type ApprovalDeltaInput = {
  npcId: string
  delta: number
  reason: string
}

export type ApprovalChangeApplied = {
  npcId: string
  name: string
  before: number
  after: number
  delta: number
  bandBefore: ApprovalBand
  bandAfter: ApprovalBand
  reason: string
  departed?: true
}

export const recruitedCompanionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  archetype: z.string().optional(),
  race: z.string().optional(),
  statBlock: z.string().optional(),
  joinedAtEncounterId: z.string().min(1),
  active: z.boolean(),
  departed: z.literal(true).optional(),
  departedReason: z.string().optional(),
  hitPoints: z.number().int().min(0).optional(),
  maxHitPoints: z.number().int().min(1).optional(),
})

export const campTalkRecordSchema = z.object({
  companionId: z.string().min(1),
  heroId: z.string().min(1),
  topic: z.string().min(1),
  atEncounterId: z.string().optional(),
  turnOrder: z.number().int().min(0).optional(),
})

export const npcGoalRecordSchema = z.object({
  npcId: z.string().min(1),
  name: z.string().optional(),
  goal: z.string().min(1),
  status: z.enum(NPC_GOAL_STATUSES),
  progress: z.string().optional(),
  updatedAtEncounterId: z.string().optional(),
})

export const approvalPatchItemSchema = z.object({
  npcId: z.string().min(1),
  delta: z.number().int().min(-MAX_APPROVAL_DELTA_PER_TURN).max(MAX_APPROVAL_DELTA_PER_TURN),
  reason: z.string().min(1).max(200),
})

export const APPROVAL_DISPOSITIONS: Record<ApprovalBand, string> = {
  hostile: "Bitter and ready to walk away.",
  wary: "Guarded and skeptical of your choices.",
  neutral: "Judging you by your deeds.",
  warm: "Trusting and glad to travel beside you.",
  devoted: "Steadfast and fiercely loyal.",
}

export function clampApproval(score: number): number {
  return Math.max(APPROVAL_MIN, Math.min(APPROVAL_MAX, Math.round(score)))
}

export function approvalBand(score: number): ApprovalBand {
  if (score <= -50) return "hostile"
  if (score <= -15) return "wary"
  if (score < 15) return "neutral"
  if (score < 50) return "warm"
  return "devoted"
}

/**
 * Recruit an authored NPC into the party so they travel across scenes and adventures.
 * Rejects dead NPCs or already-departed companions (unless explicitly re-recruited).
 */
export function recruitCompanion(
  state: Partial<WorldState> | undefined,
  companion: Omit<RecruitedCompanion, "active" | "departed" | "departedReason"> & { initialApproval?: number },
  opts: { maxActive?: number } = {}
): { ok: true; worldState: WorldState; active: boolean } | { ok: false; problem: string; worldState: WorldState } {
  const ws = normalizeWorldState(state)
  if (ws.deadNpcs[companion.id]) {
    return { ok: false, problem: `${companion.name} is dead and cannot join the party.`, worldState: ws }
  }
  const existing = ws.companions?.[companion.id]
  if (existing?.departed) {
    return { ok: false, problem: `${companion.name} already left the party and refuses to return.`, worldState: ws }
  }
  const maxActive = opts.maxActive ?? DEFAULT_MAX_ACTIVE_COMPANIONS
  const currentActive = Object.values(ws.companions ?? {}).filter((c) => c.active && !c.departed && c.id !== companion.id).length
  const active = currentActive < maxActive
  const nextCompanions: Record<string, RecruitedCompanion> = {
    ...(ws.companions ?? {}),
    [companion.id]: {
      id: companion.id,
      name: companion.name,
      ...(companion.archetype ? { archetype: companion.archetype } : {}),
      ...(companion.race ? { race: companion.race } : {}),
      ...(companion.statBlock ? { statBlock: companion.statBlock } : {}),
      joinedAtEncounterId: companion.joinedAtEncounterId,
      active,
      ...(companion.hitPoints !== undefined ? { hitPoints: companion.hitPoints } : {}),
      ...(companion.maxHitPoints !== undefined ? { maxHitPoints: companion.maxHitPoints } : {}),
    },
  }
  const nextApproval = { ...(ws.approval ?? {}) }
  if (nextApproval[companion.id] === undefined) {
    nextApproval[companion.id] = clampApproval(companion.initialApproval ?? 0)
  }
  return {
    ok: true,
    active,
    worldState: { ...ws, companions: nextCompanions, approval: nextApproval },
  }
}

/** Move a recruited companion between the active party and camp. */
export function swapCampCompanion(
  state: Partial<WorldState> | undefined,
  companionId: string,
  active: boolean,
  opts: { maxActive?: number } = {}
): { ok: true; worldState: WorldState } | { ok: false; problem: string; worldState: WorldState } {
  const ws = normalizeWorldState(state)
  const target = ws.companions?.[companionId]
  if (!target) {
    return { ok: false, problem: `No recruited companion "${companionId}" found.`, worldState: ws }
  }
  if (target.departed) {
    return { ok: false, problem: `${target.name} has permanently left the party.`, worldState: ws }
  }
  if (ws.deadNpcs[companionId]) {
    return { ok: false, problem: `${target.name} has fallen and cannot be swapped in.`, worldState: ws }
  }
  const maxActive = opts.maxActive ?? DEFAULT_MAX_ACTIVE_COMPANIONS
  if (active && !target.active) {
    const activeCount = Object.values(ws.companions ?? {}).filter((c) => c.active && !c.departed).length
    if (activeCount >= maxActive) {
      return { ok: false, problem: `Active companion roster is full (${maxActive}). Send someone to camp first.`, worldState: ws }
    }
  }
  return {
    ok: true,
    worldState: {
      ...ws,
      companions: {
        ...(ws.companions ?? {}),
        [companionId]: { ...target, active },
      },
    },
  }
}

/** Return living, non-departed recruited companions currently in the active party. */
export function activeRecruitedCompanions(state: Partial<WorldState> | undefined): RecruitedCompanion[] {
  const ws = normalizeWorldState(state)
  return Object.values(ws.companions ?? {}).filter((c) => c.active && !c.departed && !ws.deadNpcs[c.id])
}

/** Return living, non-departed recruited companions waiting at camp. */
export function campCompanions(state: Partial<WorldState> | undefined): RecruitedCompanion[] {
  const ws = normalizeWorldState(state)
  return Object.values(ws.companions ?? {}).filter((c) => !c.active && !c.departed && !ws.deadNpcs[c.id])
}

/** Persist updated HP for recruited companions after a scene or rest. */
export function syncRecruitedCompanionVitals(
  state: Partial<WorldState> | undefined,
  characters: ReadonlyArray<{ id: string; hitPoints?: number; maxHitPoints?: number }>
): WorldState {
  const ws = normalizeWorldState(state)
  if (!ws.companions || Object.keys(ws.companions).length === 0) return ws
  const nextCompanions = { ...ws.companions }
  let changed = false
  for (const c of characters) {
    const comp = nextCompanions[c.id]
    if (!comp || comp.departed) continue
    if (c.hitPoints !== undefined && c.hitPoints !== comp.hitPoints) {
      nextCompanions[c.id] = {
        ...comp,
        hitPoints: Math.max(0, Math.round(c.hitPoints)),
        ...(c.maxHitPoints !== undefined ? { maxHitPoints: Math.max(1, Math.round(c.maxHitPoints)) } : {}),
      }
      changed = true
    }
  }
  return changed ? { ...ws, companions: nextCompanions } : ws
}

/**
 * Apply bounded per-turn companion approval deltas (clamped to [-10, +10] per entry,
 * total clamped to [-100, +100]). Any companion whose approval falls to or below
 * APPROVAL_DEPARTURE_THRESHOLD (-75) permanently departs the party.
 */
export function applyApprovalPatch(
  state: Partial<WorldState> | undefined,
  deltas: readonly ApprovalDeltaInput[] | undefined,
  opts: { allowedNpcIds?: readonly string[]; npcNames?: Record<string, string> } = {}
): { worldState: WorldState; changes: ApprovalChangeApplied[]; departures: ApprovalChangeApplied[] } {
  const ws = normalizeWorldState(state)
  if (!deltas?.length) return { worldState: ws, changes: [], departures: [] }

  const allowed = opts.allowedNpcIds ? new Set(opts.allowedNpcIds) : null
  const nextApproval = { ...(ws.approval ?? {}) }
  const nextCompanions = ws.companions ? { ...ws.companions } : {}
  const changes: ApprovalChangeApplied[] = []
  const departures: ApprovalChangeApplied[] = []
  const seen = new Set<string>()

  for (const entry of deltas) {
    const reason = entry.reason?.trim()
    if (!reason || seen.has(entry.npcId)) continue
    if (allowed && !allowed.has(entry.npcId)) continue
    if (ws.deadNpcs[entry.npcId]) continue
    const comp = nextCompanions[entry.npcId]
    if (comp?.departed) continue

    const bounded = Math.max(-MAX_APPROVAL_DELTA_PER_TURN, Math.min(MAX_APPROVAL_DELTA_PER_TURN, Math.round(entry.delta)))
    if (bounded === 0) continue

    seen.add(entry.npcId)
    const before = nextApproval[entry.npcId] ?? 0
    const after = clampApproval(before + bounded)
    nextApproval[entry.npcId] = after

    const name = comp?.name ?? opts.npcNames?.[entry.npcId] ?? entry.npcId
    const change: ApprovalChangeApplied = {
      npcId: entry.npcId,
      name,
      before,
      after,
      delta: after - before,
      bandBefore: approvalBand(before),
      bandAfter: approvalBand(after),
      reason,
    }

    if (after <= APPROVAL_DEPARTURE_THRESHOLD) {
      change.departed = true
      if (comp) {
        nextCompanions[entry.npcId] = {
          ...comp,
          active: false,
          departed: true,
          departedReason: reason,
        }
      }
      departures.push(change)
    }
    changes.push(change)
  }

  return {
    worldState: {
      ...ws,
      approval: nextApproval,
      ...(Object.keys(nextCompanions).length ? { companions: nextCompanions } : {}),
    },
    changes,
    departures,
  }
}

/** Add or update a cross-scene NPC goal in worldState. */
export function setNpcGoal(state: Partial<WorldState> | undefined, record: NpcGoalRecord): WorldState {
  const ws = normalizeWorldState(state)
  return {
    ...ws,
    npcGoals: {
      ...(ws.npcGoals ?? {}),
      [record.npcId]: {
        npcId: record.npcId,
        ...(record.name ? { name: record.name } : {}),
        goal: record.goal.trim(),
        status: record.status,
        ...(record.progress?.trim() ? { progress: record.progress.trim() } : {}),
        ...(record.updatedAtEncounterId ? { updatedAtEncounterId: record.updatedAtEncounterId } : {}),
      },
    },
  }
}

export function updateNpcGoal(
  state: Partial<WorldState> | undefined,
  npcId: string,
  patch: Partial<Pick<NpcGoalRecord, "status" | "progress" | "goal" | "updatedAtEncounterId">>
): WorldState {
  const ws = normalizeWorldState(state)
  const current = ws.npcGoals?.[npcId]
  if (!current) return ws
  return setNpcGoal(ws, {
    ...current,
    ...(patch.goal ? { goal: patch.goal } : {}),
    ...(patch.status ? { status: patch.status } : {}),
    ...(patch.progress !== undefined ? { progress: patch.progress } : {}),
    ...(patch.updatedAtEncounterId ? { updatedAtEncounterId: patch.updatedAtEncounterId } : {}),
  })
}

/**
 * Structured Camp Scene before a Long Rest settles:
 * lets the party swap active/camp companions, hold private one-on-one companion talks,
 * and store/retrieve gear in the shared Party Pack. Refused during combat.
 */
export type CampBeatPlan = {
  available: true
  activeCompanions: Array<RecruitedCompanion & { approval: number; band: ApprovalBand }>
  campCompanions: Array<RecruitedCompanion & { approval: number; band: ApprovalBand }>
  talkableCompanionIds: string[]
  partyPackCount: number
}

export function prepareCampBeat(args: {
  characters: ReadonlyArray<ModeCharacter>
  worldState?: Partial<WorldState>
  partyPack?: PartyPack
}): CampBeatPlan | { available: false; problem: string } {
  const refusal = restRefused({ kind: "long", inFight: inCombat({ characters: args.characters }) })
  if (refusal) return { available: false, problem: refusal.text }

  const ws = normalizeWorldState(args.worldState)
  const enrich = (c: RecruitedCompanion) => {
    const approval = ws.approval?.[c.id] ?? 0
    return { ...c, approval, band: approvalBand(approval) }
  }
  const active = activeRecruitedCompanions(ws).map(enrich)
  const atCamp = campCompanions(ws).map(enrich)
  const talkableCompanionIds = [...active, ...atCamp].map((c) => c.id)

  return {
    available: true,
    activeCompanions: active,
    campCompanions: atCamp,
    talkableCompanionIds,
    partyPackCount: (args.partyPack?.gear.length ?? 0) + (args.partyPack?.items.length ?? 0),
  }
}

/**
 * Conduct a one-on-one companion talk (e.g., around the campfire before a Long Rest).
 * Emits a private beat between `heroId` and `companionId`, records the conversation topic,
 * and applies any bounded approval shift (which can also trigger departure if <= -75).
 */
export function runCompanionCampTalk(args: {
  worldState?: Partial<WorldState>
  companionId: string
  heroId: string
  topic: string
  companionReply: string
  approvalDelta?: number
  approvalReason?: string
  encounterId?: string
  turnOrder?: number
}):
  | { ok: true; worldState: WorldState; beat: StoryBeat; change?: ApprovalChangeApplied; departed: boolean }
  | { ok: false; problem: string; worldState: WorldState } {
  const ws = normalizeWorldState(args.worldState)
  const comp = ws.companions?.[args.companionId]
  if (!comp) return { ok: false, problem: `No recruited companion "${args.companionId}" is in the party or camp.`, worldState: ws }
  if (comp.departed) return { ok: false, problem: `${comp.name} has already left the party.`, worldState: ws }
  if (ws.deadNpcs[args.companionId]) return { ok: false, problem: `${comp.name} is dead.`, worldState: ws }

  let nextWs: WorldState = {
    ...ws,
    campTalks: [
      ...(ws.campTalks ?? []),
      {
        companionId: comp.id,
        heroId: args.heroId,
        topic: args.topic.trim(),
        ...(args.encounterId ? { atEncounterId: args.encounterId } : {}),
        ...(args.turnOrder !== undefined ? { turnOrder: args.turnOrder } : {}),
      },
    ],
  }

  let change: ApprovalChangeApplied | undefined
  let departed = false
  if (args.approvalDelta && args.approvalDelta !== 0) {
    const applied = applyApprovalPatch(nextWs, [
      { npcId: comp.id, delta: args.approvalDelta, reason: args.approvalReason?.trim() || args.topic.trim() },
    ])
    nextWs = applied.worldState
    change = applied.changes[0]
    departed = applied.departures.length > 0
  }

  const beat: StoryBeat = {
    kind: "line",
    by: { step: "npc", character: comp.id, for: args.heroId },
    speaker: comp.id,
    to: args.heroId,
    text: args.companionReply.trim(),
    private: true,
  }

  return { ok: true, worldState: nextWs, beat, ...(change ? { change } : {}), departed }
}

export function storeItemAtCamp(pack: PartyPack | undefined, entry: PackEntryData): PartyPack {
  const base = normalizePartyPack(pack)
  return { ...base, gear: addPackEntries(base.gear, [entry]) }
}

export function retrieveItemFromCamp(
  pack: PartyPack | undefined,
  id: string,
  count = 1
): { pack: PartyPack; removed?: PackEntryData } {
  const base = normalizePartyPack(pack)
  const idx = base.gear.findIndex((e) => e.id === id)
  if (idx < 0) return { pack: base }
  const res = removePackEntryAt(base.gear, idx, count)
  return { pack: { ...base, gear: res.entries }, removed: res.removed }
}

/**
 * Settle the camp's Long Rest after optional swaps, gear storage, and one-on-one talks,
 * enforcing combat refusal and the SRD 5.2.1 16-hour post-rest cooldown via AdventureClock.
 */
export function settleCampLongRest<T extends Parameters<typeof partyRest>[0][number]>(args: {
  characters: readonly T[]
  worldState?: Partial<WorldState>
  clock?: AdventureClock
  roll: (sides: number) => number
}): { ok: true; rest: ReturnType<typeof partyRest<T>>; clock: AdventureClock; worldState: WorldState } | { ok: false; problem: string } {
  const refusal = restRefused({ kind: "long", inFight: inCombat({ characters: args.characters as readonly ModeCharacter[] }) })
  if (refusal) return { ok: false, problem: refusal.text }

  const cooldown = canStartLongRest(args.clock)
  if (!cooldown.allowed) {
    return { ok: false, problem: `Too soon after the last Long Rest (${cooldown.hoursRemaining} hours remaining).` }
  }
  const clocked = advanceRestClock(args.clock, "long")

  const rest = partyRest(args.characters, "long", args.roll, { startSeconds: args.clock?.seconds })
  const worldState = syncRecruitedCompanionVitals(args.worldState, rest.characters as Array<{ id: string; hitPoints?: number }>)
  return { ok: true, rest, clock: clocked.clock, worldState }
}

/** Prompt note feeding companion approval scores, bands, and tone guidance to the GM and NPCs. */
export function companionApprovalPromptNote(state: Partial<WorldState> | undefined, npcNames?: Record<string, string>): string {
  const ws = normalizeWorldState(state)
  const ids = new Set([...Object.keys(ws.companions ?? {}), ...Object.keys(ws.approval ?? {})])
  if (ids.size === 0) return ""

  const lines: string[] = []
  for (const id of ids) {
    if (ws.deadNpcs[id]) continue
    const comp = ws.companions?.[id]
    const name = comp?.name ?? npcNames?.[id] ?? id
    const score = ws.approval?.[id] ?? 0
    const band = approvalBand(score)
    const status = comp ? (comp.departed ? "departed" : comp.active ? "in active party" : "waiting at camp") : "companion"
    const signed = score > 0 ? `+${score}` : String(score)
    lines.push(`- ${name} (${id}, ${status}): approval ${signed} (${band} — ${APPROVAL_DISPOSITIONS[band]})`)
  }
  if (!lines.length) return ""
  return `Companion Approval (let each companion's dialogue tone, banter, and trust reflect their approval band):\n${lines.join("\n")}`
}

/** Prompt note feeding persistent cross-scene NPC goals into GM and NPC prompts. */
export function npcGoalsPromptNote(state: Partial<WorldState> | undefined, filterNpcIds?: readonly string[]): string {
  const ws = normalizeWorldState(state)
  const goals = Object.values(ws.npcGoals ?? {}).filter((g) => {
    if (ws.deadNpcs[g.npcId]) return false
    if (filterNpcIds && !filterNpcIds.includes(g.npcId)) return false
    return g.status === "active"
  })
  if (!goals.length) return ""
  const lines = goals.map((g) => `- ${g.name ?? g.npcId} (${g.npcId}): ${g.goal}${g.progress ? ` [progress: ${g.progress}]` : ""}`)
  return `Active Cross-Scene NPC Goals (carry these motives forward across scenes until resolved):\n${lines.join("\n")}`
}
