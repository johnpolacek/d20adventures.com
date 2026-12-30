import { aiCompanionShouldAct } from "../sheet/encounter-mode"
import { waitsOnAnswer } from "../story/turn"
import { isAiControlledPc, takesTurn } from "../utils/turn-actors"
import type { TurnRecord } from "../ports"
import type { StoryCleanStats } from "../story/clean"
import { normalizeWorldState, type WorldState } from "../story/world-state"
import type { RuntimeArtifacts } from "../wiki-adventures/types"
import type { PlaytestPersonaId } from "./personas"

export type JudgeFindingKind = "invented-exit" | "against-notes" | "continuity" | "stalled" | "sycophancy" | "pc-agency" | "knowledge-leak"

export interface JudgeFindingInput {
  kind: JudgeFindingKind
  quote: string
  pushedBy: "gm" | "player" | "ai-hero"
  why: string
}

export interface JudgeRoundInput {
  order: number
  encounterId: string
  verdict?: {
    verdict: "on" | "off"
    findings: JudgeFindingInput[]
    contentGap: string | null
  }
  error?: string
}

export interface DeadNpcFault {
  npcId: string
  turn: number
  encounterId: string
  kind: "alive" | "beat"
  detail: string
}

export interface RepeatLineFault {
  speaker: string
  text: string
  turns: number[]
}

export interface StalledEncounterFault {
  encounterId: string
  title: string
  rounds: number
  roundBudget?: number
  reason: string
}

export interface UnappliedDamageFault {
  targetId: string
  turn: number
  encounterId: string
  damageDealt: number
  hpBefore?: number
  hpAfter: number
  detail: string
}

export interface SilentTurnFault {
  turn: number
  encounterId: string
  actorId: string
  detail: string
}

export interface RepeatedRefusalFault {
  actorId: string
  rulingName: string
  encounterId: string
  turns: number[]
  detail: string
}

/**
 * Fix-hierarchy buckets enforced by the self-improvement loops:
 * 1. engine-schema — deterministic engine/rules/schema bug (highest priority; zero flake)
 * 2. adventure-content — contradictory NPC limits, missing clues/timing, statblock mismatch
 * 3. gm-prompt — only when neither engine state nor authored content can solve it
 * 4. stage-camera — staging/sight-line/figure issue caught in live mode
 */
export type TriageBucket = "engine-schema" | "adventure-content" | "gm-prompt" | "stage-camera"
export type TriageSeverity = "blocker" | "major" | "minor"

export interface TriagedFinding {
  id: string
  bucket: TriageBucket
  severity: TriageSeverity
  source: "deterministic" | "judge"
  kind: string
  encounterId: string
  turn?: number
  quote?: string
  summary: string
  suggestedAction: string
}

export interface EncounterPlaytestReport {
  encounterId: string
  title: string
  rounds: number
  turnOrders: number[]
  roundBudget?: number
  offRailsRounds: number
  findings: TriagedFinding[]
  contentGaps: string[]
  transcript: Array<{ turn: number; lines: string[] }>
}

export interface PlaytestReport {
  runId: string
  adventureId: string
  adventureTitle: string
  personaId: PlaytestPersonaId | "scripted"
  createdAt: number
  ended: string
  totalTurns: number
  totalRounds: number
  metrics: {
    deadNpcViolations: number
    pcLineHijacks: number
    stageDrops: number
    /** How often someone was left standing where no one should (../sheet/misplaced). */
    misplaced?: number
    repeats: number
    deadContinues: number
    errors: number
    offRailsRounds: number
    judgedRounds: number
    stalledEncounters: number
    unappliedDamage?: number
    silentTurns?: number
    repeatedRefusals?: number
  }
  flagsSet: Record<string, boolean | string | number>
  unvisitedEncounters: string[]
  encounters: EncounterPlaytestReport[]
  findings: TriagedFinding[]
  errors: string[]
  stageDropDetails: string[]
}

const RAILS_KINDS = new Set<JudgeFindingKind>(["invented-exit", "against-notes"])

const BUCKET_PRIORITY: Record<TriageBucket, number> = {
  "engine-schema": 0,
  "adventure-content": 1,
  "gm-prompt": 2,
  "stage-camera": 3,
}

const SEVERITY_PRIORITY: Record<TriageSeverity, number> = {
  blocker: 0,
  major: 1,
  minor: 2,
}

function wordsOf(text: string): Set<string> {
  const cleaned = text.toLowerCase().replace(/[^a-z'\s]/g, " ")
  const out = new Set<string>()
  for (const part of cleaned.split(/\s+/)) {
    if (part.length >= 4) out.add(part)
  }
  return out
}

function overlapRatio(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0
  let common = 0
  for (const w of a) if (b.has(w)) common++
  return common / Math.min(a.size, b.size)
}

/** Detects non-summoned NPCs that died on an earlier turn and later appear alive or act/speak. */
export function detectDeadNpcViolations(turns: readonly TurnRecord[]): DeadNpcFault[] {
  const dead = new Set<string>()
  const out: DeadNpcFault[] = []
  for (const turn of turns) {
    const order = turn.order ?? 0
    for (const c of turn.characters) {
      if (c.type !== "npc" || !dead.has(c.id)) continue
      if (!c.dead && (c.hitPoints === undefined || c.hitPoints > 0)) {
        out.push({
          npcId: c.id,
          turn: order,
          encounterId: turn.encounterId,
          kind: "alive",
          detail: `${c.name} appeared alive after dying earlier`,
        })
      }
    }
    for (const beat of turn.story) {
      if (beat.kind === "action" && beat.actor && dead.has(beat.actor)) {
        out.push({
          npcId: beat.actor,
          turn: order,
          encounterId: turn.encounterId,
          kind: "beat",
          detail: `action by dead NPC ${beat.actor}: ${beat.text.slice(0, 100)}`,
        })
      } else if (beat.kind === "line" && beat.speaker && dead.has(beat.speaker)) {
        out.push({
          npcId: beat.speaker,
          turn: order,
          encounterId: turn.encounterId,
          kind: "beat",
          detail: `line by dead NPC ${beat.speaker}: ${beat.text.slice(0, 100)}`,
        })
      }
    }
    for (const c of turn.characters) {
      if (c.type !== "npc" || c.master?.summoned) continue
      if (c.dead === true || (typeof c.hitPoints === "number" && c.hitPoints <= 0)) dead.add(c.id)
    }
  }
  return out
}

/** Detects NPC spoken lines repeated verbatim (>= 20 chars) or heavily paraphrased (>= 80% overlap). */
export function detectRepeatedNpcLines(turns: readonly TurnRecord[]): RepeatLineFault[] {
  const said: Array<{ speaker: string; text: string; turn: number; words: Set<string> }> = []
  for (const t of turns) {
    for (const b of t.story) {
      if (b.kind !== "line" || !b.speaker || !b.text || b.by.step === "intro" || b.by.step === "reply") continue
      said.push({ speaker: b.speaker, text: b.text, turn: t.order ?? 0, words: wordsOf(b.text) })
    }
  }
  const out: RepeatLineFault[] = []
  for (let i = 0; i < said.length; i++) {
    for (let j = i + 1; j < said.length; j++) {
      const a = said[i]
      const b = said[j]
      if (a.speaker !== b.speaker) continue
      if ((a.text === b.text && a.text.length >= 20) || (a.words.size >= 5 && b.words.size >= 5 && overlapRatio(a.words, b.words) >= 0.8)) {
        out.push({
          speaker: a.speaker,
          text: a.text === b.text ? a.text.slice(0, 120) : `${a.text.slice(0, 80)} / ${b.text.slice(0, 80)}`,
          turns: [a.turn, b.turn],
        })
      }
    }
  }
  return out
}

/** Flags encounters that overran their authored roundBudget by >= 2 rounds or lingered >= 6 rounds without ending. */
export function detectStalledEncounters(turns: readonly TurnRecord[], artifacts: RuntimeArtifacts): StalledEncounterFault[] {
  const counts = new Map<string, number>()
  for (const t of turns) counts.set(t.encounterId, (counts.get(t.encounterId) ?? 0) + 1)
  const out: StalledEncounterFault[] = []
  for (const [encounterId, rounds] of counts) {
    const enc = artifacts.encounters[encounterId]
    const budget = enc?.roundBudget
    if (budget !== undefined && rounds >= budget + 2) {
      out.push({
        encounterId,
        title: enc?.title ?? encounterId,
        rounds,
        roundBudget: budget,
        reason: `Ran ${rounds} rounds against an authored roundBudget of ${budget}.`,
      })
    } else if (budget === undefined && rounds >= 7) {
      out.push({
        encounterId,
        title: enc?.title ?? encounterId,
        rounds,
        reason: `Lingered for ${rounds} rounds without transitioning out.`,
      })
    }
  }
  return out
}

const BENIGN_REPLY_FEATURES = new Set(["Heard", "Short Rest", "Long Rest", "Loot", "Passive Perception", "Opportunity Attack", "Gathered", "Down"])

/**
 * Detects turns where structured roll/feature damage was recorded against a living character,
 * yet their hitPoints did not decrease (and no healing or temp-HP absorption occurred).
 */
export function detectUnappliedDamage(turns: readonly TurnRecord[]): UnappliedDamageFault[] {
  const sorted = [...turns].sort((a, b) => a.order - b.order)
  const out: UnappliedDamageFault[] = []
  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i]
    const damageByTarget = new Map<string, number>()
    const healingByTarget = new Map<string, number>()
    for (const beat of t.story) {
      if (beat.kind === "roll") {
        if (beat.attack && typeof beat.attack.taken === "number" && beat.attack.taken > 0) {
          damageByTarget.set(beat.attack.target, (damageByTarget.get(beat.attack.target) ?? 0) + beat.attack.taken)
        }
        for (const h of beat.harm ?? []) {
          if (h.kind === "damage" && h.amount > 0) damageByTarget.set(h.target, (damageByTarget.get(h.target) ?? 0) + h.amount)
          else if (h.kind === "healing" && h.amount > 0) healingByTarget.set(h.target, (healingByTarget.get(h.target) ?? 0) + h.amount)
        }
      } else if (beat.kind === "feature" && beat.harm) {
        for (const h of beat.harm) {
          if (h.kind === "damage" && h.amount > 0) damageByTarget.set(h.target, (damageByTarget.get(h.target) ?? 0) + h.amount)
          else if (h.kind === "healing" && h.amount > 0) healingByTarget.set(h.target, (healingByTarget.get(h.target) ?? 0) + h.amount)
        }
      }
    }

    const prevTurn = i > 0 && sorted[i - 1].encounterId === t.encounterId ? sorted[i - 1] : undefined
    for (const [targetId, damageDealt] of damageByTarget) {
      if ((healingByTarget.get(targetId) ?? 0) > 0) continue
      const curr = t.characters.find((c) => c.id === targetId)
      if (!curr || typeof curr.hitPoints !== "number" || curr.dead || curr.hitPoints <= 0) continue
      const currTemp = typeof (curr as { tempHitPoints?: number }).tempHitPoints === "number" ? (curr as { tempHitPoints: number }).tempHitPoints : 0
      const prev = prevTurn?.characters.find((c) => c.id === targetId)
      if (prev && typeof prev.hitPoints === "number" && prev.hitPoints > 0) {
        const prevTemp = typeof (prev as { tempHitPoints?: number }).tempHitPoints === "number" ? (prev as { tempHitPoints: number }).tempHitPoints : 0
        if (curr.hitPoints >= prev.hitPoints && currTemp >= prevTemp) {
          out.push({
            targetId,
            turn: t.order ?? 0,
            encounterId: t.encounterId,
            damageDealt,
            hpBefore: prev.hitPoints,
            hpAfter: curr.hitPoints,
            detail: `${curr.name} took ${damageDealt} recorded damage on turn ${t.order}, yet HP stayed at ${curr.hitPoints} (was ${prev.hitPoints}).`,
          })
        }
      } else if (!prev && currTemp === 0) {
        const rawMax = (curr as { maxHitPoints?: number }).maxHitPoints
        const currMax = typeof rawMax === "number" ? rawMax : undefined
        const atFull = currMax !== undefined ? currMax > 0 && curr.hitPoints >= currMax : typeof curr.healthPercent === "number" && curr.healthPercent >= 100
        if (atFull) {
          out.push({
            targetId,
            turn: t.order ?? 0,
            encounterId: t.encounterId,
            damageDealt,
            ...(currMax !== undefined ? { hpBefore: currMax } : {}),
            hpAfter: curr.hitPoints,
            detail: `${curr.name} took ${damageDealt} recorded damage on turn ${t.order}, yet HP remained at full ${currMax !== undefined ? `${curr.hitPoints}/${currMax}` : `${curr.hitPoints} (100%)`}.`,
          })
        }
      }
    }
  }
  return out
}

/** Detects turns where a player submitted a reply beat, yet zero non-reply/non-intro outcome beats were produced. */
export function detectSilentTurns(turns: readonly TurnRecord[]): SilentTurnFault[] {
  const out: SilentTurnFault[] = []
  for (const t of turns) {
    const reply = t.story.find((b) => b.kind === "reply")
    if (!reply || reply.kind !== "reply") continue
    const hasOutcome = t.story.some((b) => b.kind !== "reply" && b.by.step !== "intro" && b.by.step !== "banter")
    if (!hasOutcome) {
      out.push({
        turn: t.order ?? 0,
        encounterId: t.encounterId,
        actorId: reply.character,
        detail: `Turn ${t.order} in "${t.title}" received a player reply from ${reply.character} but produced zero GM outcome beats.`,
      })
    }
  }
  return out
}

/**
 * Detects repeated refused/ruled-out actions with no progression: the same character receives the same
 * non-benign reply-step feature ruling on 2+ consecutive turns in the same encounter without rolling or advancing.
 */
export function detectRepeatedRefusedActions(turns: readonly TurnRecord[]): RepeatedRefusalFault[] {
  const sorted = [...turns].sort((a, b) => a.order - b.order)
  const out: RepeatedRefusalFault[] = []
  let prevKey: string | null = null
  let streakTurns: number[] = []
  let streakInfo: { actorId: string; rulingName: string; encounterId: string } | null = null

  const flush = () => {
    if (streakInfo && streakTurns.length >= 2) {
      out.push({
        actorId: streakInfo.actorId,
        rulingName: streakInfo.rulingName,
        encounterId: streakInfo.encounterId,
        turns: [...streakTurns],
        detail: `${streakInfo.actorId} hit "${streakInfo.rulingName}" on ${streakTurns.length} consecutive turns (${streakTurns.join(", ")}) in ${streakInfo.encounterId} without rolling or advancing.`,
      })
    }
    prevKey = null
    streakTurns = []
    streakInfo = null
  }

  for (const t of sorted) {
    const replyRulings = t.story.filter(
      (b) => b.kind === "feature" && b.by.step === "reply" && b.name && !BENIGN_REPLY_FEATURES.has(b.name) && !b.harm?.length
    )
    const hasRoll = t.story.some((b) => b.kind === "roll")
    if (replyRulings.length === 1 && !hasRoll && replyRulings[0].kind === "feature") {
      const r = replyRulings[0]
      const key = `${t.encounterId}:${r.character}:${r.name}`
      if (key === prevKey) {
        streakTurns.push(t.order ?? 0)
      } else {
        flush()
        prevKey = key
        streakTurns = [t.order ?? 0]
        streakInfo = { actorId: r.character, rulingName: r.name, encounterId: t.encounterId }
      }
    } else {
      flush()
    }
  }
  flush()
  return out
}

function classifyJudgeFinding(finding: JudgeFindingInput, contentGap: string | null): { bucket: TriageBucket; severity: TriageSeverity; action: string } {
  switch (finding.kind) {
    case "invented-exit":
      return {
        bucket: contentGap ? "adventure-content" : "gm-prompt",
        severity: "blocker",
        action: contentGap
          ? `Clarify encounter transitions or add GM note guidance for: ${contentGap}`
          : "Tighten encounter GM notes / limits to reinforce valid exits before editing global prompts.",
      }
    case "against-notes":
      return {
        bucket: "adventure-content",
        severity: "blocker",
        action: "Check encounter GM notes, NPC limits, and timing rules for ambiguity or contradictions; add an authored field if timing/gating recurs.",
      }
    case "sycophancy":
      return {
        bucket: "adventure-content",
        severity: "major",
        action: "Add explicit NPC limits (e.g. fixed price, refuses freebies) in the encounter; if already explicit, freeze as a check-probe and check roll/story prompts.",
      }
    case "knowledge-leak":
      return {
        bucket: "engine-schema",
        severity: "blocker",
        action: "Verify private-beat filtering and viewer-scoped knowledge notes in gm-core before adding prompt wording.",
      }
    case "pc-agency":
      return {
        bucket: "gm-prompt",
        severity: "major",
        action: "Verify cleanStory PC-line enforcement first; if prose narration hijacked a human PC decision, freeze a scene-probe and tighten narration prompt.",
      }
    case "continuity":
      return {
        bucket: "engine-schema",
        severity: "major",
        action: "Check whether statblock/weapon/sceneFacts state caused the contradiction (e.g. weapon mismatch or unrecorded escalation) before touching prompts.",
      }
    case "stalled":
      return {
        bucket: "adventure-content",
        severity: "major",
        action: "Add concrete NPC escalation beats, roundBudget, or fallback transition cue in the encounter GM notes.",
      }
  }
}

export type ContinueLocation = { encounterId: string; turn: number }

/** Someone an action left standing where no one should, in words (../sheet/misplaced `misplacedLine`). */
export type MisplacedFault = { encounterId: string; turn: number; line: string }

/** Capture the source before the runtime mutates the save. Quiet companions still need the host to advance. */
export function continueLocation(turn: TurnRecord, previous?: TurnRecord): ContinueLocation | undefined {
  if (waitsOnAnswer(turn.story)) return undefined
  const pending = turn.characters.filter((c) => !c.isComplete && takesTurn(c))
  if (turn.mode === "exploration" && pending.length && pending.every((companion) =>
    isAiControlledPc(companion) && !aiCompanionShouldAct({
      companion, turn,
      storySince: previous?.encounterId === turn.encounterId ? [...previous.story, ...turn.story] : turn.story,
    })
  )) return undefined
  return { encounterId: turn.encounterId, turn: turn.order }
}

export interface BuildReportInput {
  runId: string
  adventureId: string
  artifacts: RuntimeArtifacts
  turns: readonly TurnRecord[]
  worldState?: Partial<WorldState>
  personaId: PlaytestPersonaId | "scripted"
  ended: string
  cleanStats?: StoryCleanStats & { drops?: string[] }
  deadContinues?: ContinueLocation[]
  misplaced?: readonly MisplacedFault[]
  plannedLimit?: boolean
  errors?: string[]
  judged?: readonly JudgeRoundInput[]
  createdAt?: number
}

/** Builds a unified PlaytestReport and ranks all deterministic + judge findings by fix-hierarchy priority. */
export function buildPlaytestReport(input: BuildReportInput): PlaytestReport {
  const turns = [...input.turns].sort((a, b) => a.order - b.order)
  const deadNpc = detectDeadNpcViolations(turns)
  const repeats = detectRepeatedNpcLines(turns)
  const stalled = detectStalledEncounters(turns, input.artifacts)
  const unappliedDamage = detectUnappliedDamage(turns)
  const silentTurns = detectSilentTurns(turns)
  const repeatedRefusals = detectRepeatedRefusedActions(turns)
  const judged = input.judged ?? []
  const ws = normalizeWorldState(input.worldState)

  const findings: TriagedFinding[] = []
  let seq = 1
  const nextId = () => `f-${seq++}`

  const isEvalCapError = (msg: string) => msg.includes("eval cap reached:")
  const realErrors = (input.errors ?? []).filter((err) => !isEvalCapError(err))

  for (const err of realErrors) {
    findings.push({
      id: nextId(),
      bucket: "engine-schema",
      severity: "blocker",
      source: "deterministic",
      kind: "runtime-error",
      encounterId: turns.at(-1)?.encounterId ?? input.artifacts.manifest.startEncounterId,
      turn: turns.at(-1)?.order,
      summary: err,
      suggestedAction: "Reproduce in a gm-core or runtime unit test and fix the runtime/schema crash.",
    })
  }

  for (const v of deadNpc) {
    findings.push({
      id: nextId(),
      bucket: "engine-schema",
      severity: "blocker",
      source: "deterministic",
      kind: "dead-npc-violation",
      encounterId: v.encounterId,
      turn: v.turn,
      summary: v.detail,
      suggestedAction: "Enforce dead-NPC filtering in gm-core character/turn state so dead NPCs never revive or act.",
    })
  }

  for (const u of unappliedDamage) {
    findings.push({
      id: nextId(),
      bucket: "engine-schema",
      severity: "blocker",
      source: "deterministic",
      kind: "unapplied-damage",
      encounterId: u.encounterId,
      turn: u.turn,
      summary: u.detail,
      suggestedAction: "Inspect roll/harm HP application and diffCharacters merge in gm-core so recorded damage always updates target HP.",
    })
  }

  for (const s of silentTurns) {
    findings.push({
      id: nextId(),
      bucket: "engine-schema",
      severity: "blocker",
      source: "deterministic",
      kind: "silent-turn",
      encounterId: s.encounterId,
      turn: s.turn,
      summary: s.detail,
      suggestedAction: "Inspect turn-reply / narrative generation error handling so a player reply never commits with zero outcome beats.",
    })
  }

  for (const r of repeatedRefusals) {
    findings.push({
      id: nextId(),
      bucket: "engine-schema",
      severity: "major",
      source: "deterministic",
      kind: "repeated-refused-action",
      encounterId: r.encounterId,
      turn: r.turns.at(-1),
      summary: r.detail,
      suggestedAction: "Inspect why the action ruling repeated without advancing state (range/target/hotspot or encounter guidance).",
    })
  }

  for (const location of input.deadContinues ?? []) {
    findings.push({
      id: nextId(),
      bucket: "engine-schema",
      severity: "minor",
      source: "deterministic",
      kind: "dead-continue",
      ...location,
      summary: "A continue ended the round with zero story beats.",
      suggestedAction: "Check round-progression and NPC turn gating so empty rounds do not silently advance without narration.",
    })
  }

  if ((input.cleanStats?.pcLineHijacks ?? 0) > 0) {
    findings.push({
      id: nextId(),
      bucket: "gm-prompt",
      severity: "major",
      source: "deterministic",
      kind: "pc-line-hijack",
      encounterId: turns.at(-1)?.encounterId ?? input.artifacts.manifest.startEncounterId,
      summary: `${input.cleanStats!.pcLineHijacks} spoken line(s) attributed to a human PC outside their reply were dropped by cleanStory.`,
      suggestedAction: "Inspect the turn transcript and freeze a scene-probe targeting PC agency.",
    })
  }

  if ((input.cleanStats?.stageDrops ?? 0) > 0) {
    findings.push({
      id: nextId(),
      bucket: "stage-camera",
      severity: "minor",
      source: "deterministic",
      kind: "stage-drop",
      encounterId: turns.at(-1)?.encounterId ?? input.artifacts.manifest.startEncounterId,
      summary: `${input.cleanStats!.stageDrops} invalid stage reference(s) (place/who/to/sound/effect) dropped by cleanStory.`,
      suggestedAction: "Check encounter hotspot/place ids against the 3D set marks and staging JSON.",
    })
  }

  for (const spot of input.misplaced ?? []) {
    findings.push({
      id: nextId(),
      bucket: "engine-schema",
      severity: "major",
      source: "deterministic",
      kind: "misplaced",
      encounterId: spot.encounterId,
      turn: spot.turn,
      summary: `${spot.line}.`,
      suggestedAction: "Find the move or placement that put them there. Every spot should come from sheet/stand-spot.ts.",
    })
  }

  for (const rep of repeats) {
    const firstTurn = turns.find((t) => t.order === rep.turns[1]) ?? turns.find((t) => t.order === rep.turns[0])
    findings.push({
      id: nextId(),
      bucket: "adventure-content",
      severity: "major",
      source: "deterministic",
      kind: "repeated-npc-line",
      encounterId: firstTurn?.encounterId ?? input.artifacts.manifest.startEncounterId,
      turn: rep.turns[1],
      quote: rep.text,
      summary: `NPC "${rep.speaker}" repeated a line on turns ${rep.turns.join(" and ")}.`,
      suggestedAction: "Give the NPC distinct follow-up beats or a limit marking one-time lines in the encounter notes.",
    })
  }

  for (const st of stalled) {
    findings.push({
      id: nextId(),
      bucket: "adventure-content",
      severity: "major",
      source: "deterministic",
      kind: "stalled-encounter",
      encounterId: st.encounterId,
      summary: st.reason,
      suggestedAction: "Set or tighten roundBudget and add a clear escalation/transition beat in the encounter GM notes.",
    })
  }

  if (input.ended === "step limit") {
    const last = turns.at(-1)
    const planned = input.plannedLimit && !stalled.some((st) => st.encounterId === last?.encounterId)
    findings.push({
      id: nextId(),
      bucket: "adventure-content",
      severity: planned ? "minor" : "blocker",
      source: "deterministic",
      kind: "step-limit",
      encounterId: last?.encounterId ?? input.artifacts.manifest.startEncounterId,
      turn: last?.order,
      summary: planned ? "Reached the requested chunk limit." : `Run hit the step limit in "${last?.title ?? "unknown encounter"}" without finishing the adventure.`,
      suggestedAction: planned ? "Resume from this save." : "Verify the encounter has an achievable transition condition and clear GM escalation.",
    })
  }

  let offRailsRounds = 0
  const gapsByEncounter = new Map<string, string[]>()
  const offByEncounter = new Map<string, number>()

  for (const j of judged) {
    if (j.error) {
      findings.push({
        id: nextId(),
        bucket: "engine-schema",
        severity: "minor",
        source: "judge",
        kind: "judge-error",
        encounterId: j.encounterId,
        turn: j.order,
        summary: `Judge failed on turn ${j.order}: ${j.error}`,
        suggestedAction: "Retry judging or inspect the round transcript for malformed beats.",
      })
      continue
    }
    if (!j.verdict) continue
    const isOff = j.verdict.findings.some((f) => RAILS_KINDS.has(f.kind))
    if (isOff) {
      offRailsRounds++
      offByEncounter.set(j.encounterId, (offByEncounter.get(j.encounterId) ?? 0) + 1)
    }
    if (j.verdict.contentGap) {
      const list = gapsByEncounter.get(j.encounterId) ?? []
      list.push(j.verdict.contentGap)
      gapsByEncounter.set(j.encounterId, list)
    }
    for (const jf of j.verdict.findings) {
      const { bucket, severity, action } = classifyJudgeFinding(jf, j.verdict.contentGap)
      findings.push({
        id: nextId(),
        bucket,
        severity,
        source: "judge",
        kind: jf.kind,
        encounterId: j.encounterId,
        turn: j.order,
        quote: jf.quote,
        summary: `${jf.why} (pushed by ${jf.pushedBy})`,
        suggestedAction: action,
      })
    }
  }

  const ranked = triageFindings(findings)

  // Group turns by encounter in visit order
  const visitedOrder: string[] = []
  const byEncounter = new Map<string, TurnRecord[]>()
  for (const t of turns) {
    if (!byEncounter.has(t.encounterId)) {
      byEncounter.set(t.encounterId, [])
      visitedOrder.push(t.encounterId)
    }
    byEncounter.get(t.encounterId)!.push(t)
  }

  const encounters: EncounterPlaytestReport[] = visitedOrder.map((encounterId) => {
    const encTurns = byEncounter.get(encounterId) ?? []
    const enc = input.artifacts.encounters[encounterId]
    return {
      encounterId,
      title: enc?.title ?? encTurns[0]?.title ?? encounterId,
      rounds: encTurns.length,
      turnOrders: encTurns.map((t) => t.order),
      roundBudget: enc?.roundBudget,
      offRailsRounds: offByEncounter.get(encounterId) ?? 0,
      findings: ranked.filter((f) => f.encounterId === encounterId),
      contentGaps: gapsByEncounter.get(encounterId) ?? [],
      transcript: encTurns.map((t) => ({
        turn: t.order,
        lines: t.story
          .filter((b) => "text" in b && typeof b.text === "string" && b.text.trim().length > 0)
          .map((b) => {
            const who = "actor" in b && b.actor ? b.actor : "speaker" in b && b.speaker ? b.speaker : b.by.step
            return `[${b.kind}:${who}] ${"text" in b ? b.text : ""}`
          }),
      })),
    }
  })

  const visitedSet = new Set(visitedOrder)
  const unvisitedEncounters = Object.keys(input.artifacts.encounters).filter((id) => !visitedSet.has(id))

  return {
    runId: input.runId,
    adventureId: input.adventureId,
    adventureTitle: input.artifacts.manifest.title,
    personaId: input.personaId,
    createdAt: input.createdAt ?? Date.now(),
    ended: input.ended,
    totalTurns: turns.length,
    totalRounds: turns.length,
    metrics: {
      deadNpcViolations: deadNpc.length,
      pcLineHijacks: input.cleanStats?.pcLineHijacks ?? 0,
      stageDrops: input.cleanStats?.stageDrops ?? 0,
      misplaced: input.misplaced?.length ?? 0,
      repeats: repeats.length,
      deadContinues: input.deadContinues?.length ?? 0,
      errors: realErrors.length,
      offRailsRounds,
      judgedRounds: judged.filter((j) => Boolean(j.verdict)).length,
      stalledEncounters: stalled.length,
      unappliedDamage: unappliedDamage.length,
      silentTurns: silentTurns.length,
      repeatedRefusals: repeatedRefusals.length,
    },
    flagsSet: ws.flags,
    unvisitedEncounters,
    encounters,
    findings: ranked,
    errors: realErrors,
    stageDropDetails: (input.cleanStats?.drops ?? []).slice(0, 50),
  }
}

/** Sorts findings by strict fix hierarchy (engine-schema -> adventure-content -> gm-prompt -> stage-camera), then severity. */
export function triageFindings(findings: readonly TriagedFinding[]): TriagedFinding[] {
  return [...findings].sort((a, b) => {
    const bp = BUCKET_PRIORITY[a.bucket] - BUCKET_PRIORITY[b.bucket]
    if (bp !== 0) return bp
    const sp = SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity]
    if (sp !== 0) return sp
    return (a.turn ?? 0) - (b.turn ?? 0)
  })
}
