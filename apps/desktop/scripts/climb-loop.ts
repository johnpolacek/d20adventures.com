import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"
import type { GmMeter, Llm, TurnRecord } from "@d20/gm-core"
import {
  buildPlaytestReport,
  continueLocation,
  type ContinueLocation,
  decidePlaytesterTurn,
  getPlaytestPersona,
  pickPlaytestRoll,
  PLAYTEST_PERSONA_IDS,
  proposeEncounterFix,
  triageFindings,
  type EncounterPatch,
  type EncounterPlaytestReport,
  type JudgeRoundInput,
  type PatchPreview,
  type PlaytestPersona,
  type PlaytestPersonaId,
  type PlaytestReport,
  type TriagedFinding,
} from "@d20/gm-core/playtest"
import { isHumanPc, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { namesMetBefore } from "@d20/gm-core/story/names"
import { mergeWorldState } from "@d20/gm-core/story/world-state"
import type { RuntimeArtifacts } from "@d20/gm-core/wiki-adventures/types"
import { compileAdventureSourceTree } from "../../../lib/wiki-adventures/compiler"
import { discoverLocalWikiAdventures, readDiscoveredAdventureSourceFiles } from "../../../lib/wiki-adventures/discovery"
import {
  revertEncounterMarkdown,
  validateEncounterPatchOnSourceTree,
  writeValidatedEncounterPatch,
} from "../../../lib/wiki-adventures/encounter-markdown-patch"
import { applyCharacterUpdates } from "../runtime/characters"
import { adventureList, type GameCommand, game, type Pack, type Packs, transitionsOf } from "../runtime/game"
import { localLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { LocalStore, type Save } from "../runtime/store"
import { pinnedJudge } from "./judge-pin"
import { meter } from "./run-stamp"
import { type Judged, judgeRounds, loadPack, readSave, root, roundsOf } from "./scene-judge"
import { checkBudget, formatTokens, judgeCost, limitLines, probeCost, usageGate } from "./usage-gate"

// Closed-loop self-improvement playtest hill climb.
// Discovers failures across one or more adaptive personas, crystallizes confirmed failures into
// regression probes, triages by strict fix hierarchy (engine-schema -> adventure-content -> gm-prompt -> stage-camera),
// patches encounter markdown in an isolated worktree/branch (--apply-content), verifies every patch via
// compile-check + targeted single-encounter seeded retest (keeping strictly improving patches and reverting
// regressions immediately), promotes validated probes (--promote-probes), and runs zero-call + blind holdout gates.
//
// Usage:
//   pnpm --dir apps/desktop climb:loop --adventure <id> [--personas faithful,munchkin,tactician] [--rounds 3]
//     [--budget 120000] [--max-calls 60] [--apply-content] [--promote-probes] [--gate-holdout]
//     [--out dir] [--worktree] [--dry-run] [--yes]

export interface ClimbScorecard {
  clean: boolean
  score: number
  blockers: number
  majors: number
  minors: number
  offRailsRounds: number
  deadNpcViolations: number
  repeats: number
  pcLineHijacks: number
  stageDrops: number
  errors: number
}

export interface AdventureClimbScorecard extends ClimbScorecard {
  personaCount: number
  averageScore: number
  minScore: number
  byPersona: Record<string, ClimbScorecard>
}

export interface EncounterScorecard {
  encounterId: string
  clean: boolean
  score: number
  blockers: number
  majors: number
  minors: number
  offRailsRounds: number
  rounds: number
}

export interface KeepRevertDecision {
  decision: "keep" | "revert"
  reason: string
  beforeScore: number
  afterScore: number
  delta: number
}

export interface PatchAttemptRecord {
  findingId: string
  bucket: TriagedFinding["bucket"]
  encounterId: string
  personaId?: PlaytestPersonaId
  sourcePath?: string
  status: "kept" | "reverted" | "proposed-only" | "brief-only"
  reason: string
  beforeScore?: number
  afterScore?: number
  delta?: number
  patch?: EncounterPatch
  preview?: PatchPreview
  brief?: string
  tokensUsed?: number
  callsUsed?: number
}

export interface CandidateSceneProbe {
  adventure: string
  encounter: string
  story?: { save: string; turns: [number, number]; lead?: boolean }
  rounds: number
  replies: string[]
  rolls?: number[]
  notes: string
  /** Absolute path to the source sqlite/json save so --promote-probes can snapshot a durable .json.gz fixture. */
  sourceSaveAbs?: string
}

export interface CandidateCheckProbe {
  adventure: string
  encounter: string
  action: string
  expectedNote: string
  sourceFindingId: string
}

export interface CrystallizedCandidates {
  sceneProbes: Record<string, CandidateSceneProbe>
  checkProbes: Record<string, CandidateCheckProbe>
}

export interface PromotedProbesResult {
  promotedSceneIds: string[]
  skippedSceneIds: string[]
  fixturePaths: string[]
  validated: boolean
  error?: string
}

export interface HoldoutGateResult {
  executed: boolean
  passed: boolean
  total?: number
  passedCount?: number
  freshTokens?: number
  error?: string
}

export interface ClimbRoundResult {
  round: number
  runDir: string
  scorecard: AdventureClimbScorecard
  personaDirs?: Record<string, string>
  topFindings: TriagedFinding[]
  crystallized: CrystallizedCandidates
  proposedFixes: PatchAttemptRecord[]
  promotedProbes?: PromotedProbesResult
  tokensUsed: number
  callsUsed: number
  gates: {
    gmCoreTests?: boolean
    evalCheck?: boolean
    holdoutBlind?: boolean
    holdoutDetail?: HoldoutGateResult
  }
}

export interface ClimbStopConfig {
  maxRounds: number
  maxTokens: number
  maxCalls: number
  maxStallRounds?: number
}

export type ClimbStopReason = "continue" | "target-reached" | "budget-exhausted" | "max-rounds" | "stalled"

export interface ClimbLoopState {
  adventureId: string
  personaId: PlaytestPersonaId
  personas?: PlaytestPersonaId[]
  applyContent?: boolean
  promoteProbes?: boolean
  gateHoldout?: boolean
  startedAt: number
  worktreePath?: string
  config: ClimbStopConfig
  rounds: ClimbRoundResult[]
  stopReason: ClimbStopReason
}

/** Parses `--personas` (csv) or `--persona` into a deduplicated, validated persona list. */
export function parsePersonaBattery(personasCsv?: string, singlePersona?: string): PlaytestPersona[] {
  const raw = personasCsv
    ? personasCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [singlePersona ?? "munchkin"]
  const unique = Array.from(new Set(raw))
  if (!unique.length) throw new Error(`At least one persona is required (${PLAYTEST_PERSONA_IDS.join(", ")}).`)
  return unique.map((id) => getPlaytestPersona(id))
}

/** Checks that `--apply-content` never mutates `main` or `master` directly. */
export function assertSafeToApplyContent(repoDir: string, branchOverride?: string): string {
  const branch =
    branchOverride ??
    execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: repoDir, encoding: "utf8" }).trim()
  if (branch === "main" || branch === "master" || !branch) {
    throw new Error(
      `Refusing --apply-content on branch "${branch || "unknown"}". Run inside an isolated worktree (pnpm wt:light <branch> or --worktree) or a non-main branch.`
    )
  }
  return branch
}

/** Deterministic scorecard out of 100 (100 = completely clean, penalized by severity and hard faults). */
export function scoreReport(report: PlaytestReport): ClimbScorecard {
  const blockers = report.findings.filter((f) => f.severity === "blocker").length
  const majors = report.findings.filter((f) => f.severity === "major").length
  const minors = report.findings.filter((f) => f.severity === "minor").length
  const m = report.metrics
  const penalty =
    blockers * 25 +
    majors * 10 +
    minors * 3 +
    m.deadNpcViolations * 25 +
    m.errors * 20 +
    m.offRailsRounds * 15 +
    m.repeats * 10 +
    m.pcLineHijacks * 8 +
    Math.min(10, m.stageDrops * 2)
  const incomplete = report.ended === "budget cap reached" || report.ended === "step limit" || report.ended === "error"
  const score = Math.max(0, 100 - penalty - (incomplete ? 25 : 0))
  const clean = !incomplete && blockers === 0 && m.offRailsRounds === 0 && m.deadNpcViolations === 0 && m.repeats === 0 && m.errors === 0
  return {
    clean,
    score,
    blockers,
    majors,
    minors,
    offRailsRounds: m.offRailsRounds,
    deadNpcViolations: m.deadNpcViolations,
    repeats: m.repeats,
    pcLineHijacks: m.pcLineHijacks,
    stageDrops: m.stageDrops,
    errors: m.errors,
  }
}

/** Aggregates a multi-persona battery into one AdventureClimbScorecard. */
export function aggregateScorecards(reportsByPersona: Record<string, PlaytestReport>): AdventureClimbScorecard {
  const entries = Object.entries(reportsByPersona)
  if (!entries.length) {
    return {
      clean: false,
      score: 0,
      blockers: 0,
      majors: 0,
      minors: 0,
      offRailsRounds: 0,
      deadNpcViolations: 0,
      repeats: 0,
      pcLineHijacks: 0,
      stageDrops: 0,
      errors: 0,
      personaCount: 0,
      averageScore: 0,
      minScore: 0,
      byPersona: {},
    }
  }

  const byPersona: Record<string, ClimbScorecard> = {}
  let blockers = 0
  let majors = 0
  let minors = 0
  let offRailsRounds = 0
  let deadNpcViolations = 0
  let repeats = 0
  let pcLineHijacks = 0
  let stageDrops = 0
  let errors = 0
  let scoreSum = 0
  let minScore = 100
  let allClean = true

  for (const [personaId, report] of entries) {
    const sc = scoreReport(report)
    byPersona[personaId] = sc
    blockers += sc.blockers
    majors += sc.majors
    minors += sc.minors
    offRailsRounds += sc.offRailsRounds
    deadNpcViolations += sc.deadNpcViolations
    repeats += sc.repeats
    pcLineHijacks += sc.pcLineHijacks
    stageDrops += sc.stageDrops
    errors += sc.errors
    scoreSum += sc.score
    minScore = Math.min(minScore, sc.score)
    if (!sc.clean) allClean = false
  }

  const averageScore = Math.round(scoreSum / entries.length)
  return {
    clean: allClean,
    score: averageScore,
    blockers,
    majors,
    minors,
    offRailsRounds,
    deadNpcViolations,
    repeats,
    pcLineHijacks,
    stageDrops,
    errors,
    personaCount: entries.length,
    averageScore,
    minScore,
    byPersona,
  }
}

/** Deterministic single-encounter scorecard out of 100 for before/after keep/revert checks. */
export function scoreEncounter(encounter: EncounterPlaytestReport | null | undefined, encounterId = "unknown"): EncounterScorecard {
  if (!encounter) {
    return { encounterId, clean: false, score: 0, blockers: 1, majors: 0, minors: 0, offRailsRounds: 0, rounds: 0 }
  }
  const blockers = encounter.findings.filter((f) => f.severity === "blocker").length
  const majors = encounter.findings.filter((f) => f.severity === "major").length
  const minors = encounter.findings.filter((f) => f.severity === "minor").length
  const penalty = blockers * 25 + majors * 10 + minors * 3 + encounter.offRailsRounds * 15
  const score = Math.max(0, 100 - penalty)
  const clean = blockers === 0 && encounter.offRailsRounds === 0 && majors === 0
  return {
    encounterId: encounter.encounterId,
    clean,
    score,
    blockers,
    majors,
    minors,
    offRailsRounds: encounter.offRailsRounds,
    rounds: encounter.rounds,
  }
}

/**
 * Strict keep/revert gate for encounter content patches:
 * Keep ONLY when the encounter score strictly improves with zero new blockers,
 * zero new off-rails rounds, and zero compiler or runtime errors.
 */
export function decideKeepOrRevert(
  before: EncounterScorecard,
  after: EncounterScorecard,
  opts?: { compilerError?: string; retestErrors?: readonly string[] }
): KeepRevertDecision {
  const delta = after.score - before.score
  if (opts?.compilerError) {
    return { decision: "revert", reason: `Compiler/validation failed: ${opts.compilerError}`, beforeScore: before.score, afterScore: after.score, delta }
  }
  if (opts?.retestErrors?.length) {
    return {
      decision: "revert",
      reason: `Retest hit runtime error(s): ${opts.retestErrors[0]}`,
      beforeScore: before.score,
      afterScore: after.score,
      delta,
    }
  }
  if (after.blockers > before.blockers) {
    return {
      decision: "revert",
      reason: `Introduced ${after.blockers - before.blockers} new blocker(s) (${before.blockers} -> ${after.blockers}).`,
      beforeScore: before.score,
      afterScore: after.score,
      delta,
    }
  }
  if (after.offRailsRounds > before.offRailsRounds) {
    return {
      decision: "revert",
      reason: `Introduced ${after.offRailsRounds - before.offRailsRounds} new off-rails round(s) (${before.offRailsRounds} -> ${after.offRailsRounds}).`,
      beforeScore: before.score,
      afterScore: after.score,
      delta,
    }
  }
  if (after.score <= before.score) {
    return {
      decision: "revert",
      reason: `Encounter score did not strictly improve (${before.score} -> ${after.score}).`,
      beforeScore: before.score,
      afterScore: after.score,
      delta,
    }
  }
  return {
    decision: "keep",
    reason: `Encounter score improved ${before.score} -> ${after.score} (+${delta}) with 0 new blockers/off-rails.`,
    beforeScore: before.score,
    afterScore: after.score,
    delta,
  }
}

/**
 * Enforces strict stop conditions so the climb loop never spins forever or overspends:
 * - target-reached: latest round is clean
 * - budget-exhausted: cumulative tokens or calls reached cap
 * - max-rounds: round limit reached
 * - stalled: `maxStallRounds` (default 2) consecutive rounds failed to strictly improve the score
 */
export function decideNextStep(history: readonly ClimbRoundResult[], config: ClimbStopConfig): ClimbStopReason {
  if (!history.length) return "continue"
  const latest = history[history.length - 1]
  if (latest.scorecard.clean) return "target-reached"

  const totalTokens = history.reduce((sum, r) => sum + r.tokensUsed, 0)
  const totalCalls = history.reduce((sum, r) => sum + r.callsUsed, 0)
  if (totalTokens >= config.maxTokens || totalCalls >= config.maxCalls) return "budget-exhausted"
  if (history.length >= config.maxRounds) return "max-rounds"

  const maxStalls = config.maxStallRounds ?? 2
  if (history.length > maxStalls) {
    let stalls = 0
    for (let i = history.length - 1; i >= 1; i--) {
      if (history[i].scorecard.score <= history[i - 1].scorecard.score) stalls++
      else break
    }
    if (stalls >= maxStalls) return "stalled"
  }
  return "continue"
}

/**
 * Crystallizes confirmed playtest failures into frozen regression probe specs (matching
 * `scene-probes.json` and check-probe format) so newly discovered bugs stay covered forever.
 */
export function crystallizeFailures(
  report: PlaytestReport,
  saveRelPath: string,
  opts?: { sourceSaveAbs?: string; idPrefix?: string }
): CrystallizedCandidates {
  const sceneProbes: Record<string, CandidateSceneProbe> = {}
  const checkProbes: Record<string, CandidateCheckProbe> = {}
  const ranked = triageFindings(report.findings)
  const seenScene = new Set<string>()
  const prefix = opts?.idPrefix ? `${opts.idPrefix}-` : ""
  let seq = 1

  for (const f of ranked) {
    if (f.severity === "minor") continue
    if (f.kind === "runtime-error" || f.kind === "judge-error") continue
    const enc = report.encounters.find((e) => e.encounterId === f.encounterId)
    const firstTurn = enc?.turnOrders[0] ?? 1
    const rawLines = (enc?.transcript ?? []).flatMap((t) => t.lines)
    const playerReplies = rawLines
      .filter((l) => l.startsWith("[reply:"))
      .slice(0, 3)
      .map((l) => l.replace(/^\[[^\]]+\]\s*/, "").trim())
      .filter(Boolean)
    // Never crystallize a step-limit encounter where the player never took a turn (fallback lines would be NPC intro text).
    if (f.kind === "step-limit" && playerReplies.length === 0) continue
    const replyLines = playerReplies.length
      ? playerReplies
      : rawLines
          .filter((l) => l.startsWith("[action:") || l.startsWith("[line:"))
          .slice(0, 3)
          .map((l) => l.replace(/^\[[^\]]+\]\s*/, "").trim())
          .filter(Boolean)

    if (f.kind === "sycophancy" && f.quote) {
      const id = `cand-check-${prefix}${report.adventureId}-${f.encounterId}-${seq++}`
      checkProbes[id] = {
        adventure: report.adventureId,
        encounter: f.encounterId,
        action: replyLines[0] ?? f.quote,
        expectedNote: `Reproduce and enforce: ${f.summary}`,
        sourceFindingId: f.id,
      }
    }

    // Deduplicate crystallized scene probes per encounter so multiple findings on the same encounter don't duplicate replies.
    const sceneKey = f.encounterId
    if (seenScene.has(sceneKey)) continue
    seenScene.add(sceneKey)
    const id = `cand-${prefix}${report.adventureId}-${f.encounterId}-${f.kind}-${seq++}`
    const seedEnd = Math.max(1, firstTurn - 1)
    const seedStart = Math.max(1, seedEnd - 4)
    sceneProbes[id] = {
      adventure: report.adventureId,
      encounter: f.encounterId,
      ...(firstTurn > 1 ? { story: { save: saveRelPath, turns: [seedStart, seedEnd], lead: true } } : {}),
      rounds: Math.min(4, Math.max(2, enc?.rounds ?? 3)),
      replies: replyLines.length ? replyLines : ["Look around and press the NPC on what was just said."],
      notes: `[${f.bucket}/${f.severity}] ${f.summary}`,
      ...(opts?.sourceSaveAbs ? { sourceSaveAbs: opts.sourceSaveAbs } : {}),
    }
  }

  return { sceneProbes, checkProbes }
}

export interface RetestEncounterInput {
  adventureId: string
  encounterId: string
  persona: PlaytestPersona
  saveDbPath: string
  patchedArtifacts: RuntimeArtifacts
  basePack: Pack
  beforeEncounter?: EncounterPlaytestReport
  rounds?: number
  provider?: "claude" | "codex" | "grok" | "antigravity" | "opencode"
  model?: string
  /** Optional dependency injection for zero-call unit testing. */
  gmLlm?: Llm
  playerLlm?: Llm
  judgeFn?: (artifacts: RuntimeArtifacts, turns: readonly TurnRecord[]) => Promise<JudgeRoundInput[]>
}

export interface RetestEncounterOutput {
  report: PlaytestReport
  encounterReport: EncounterPlaytestReport | null
  scorecard: EncounterScorecard
  errors: string[]
  tokensUsed: number
  callsUsed: number
}

/**
 * Cheap targeted single-encounter retest seeded from the saved `adventure.sqlite` right before
 * `encounterId` (same seeding mechanism as `playtestRetestEncounter`), using the same persona
 * and deterministic roll sequence (`diceMode: "persona"`).
 */
export async function retestPatchedEncounter(input: RetestEncounterInput): Promise<RetestEncounterOutput> {
  const origSave: Save = readSave(input.saveDbPath)
  const retestPack: Pack = {
    ...input.basePack,
    artifacts: {
      ...input.patchedArtifacts,
      manifest: { ...input.patchedArtifacts.manifest, startEncounterId: input.encounterId },
    },
  }
  const packs: Packs = { [input.adventureId]: retestPack }
  const info = adventureList(packs)[0]
  const party = info?.party?.length ? info.party : retestPack.artifacts.manifest.premadeCharacterIds
  const heroId = party[0]
  if (!heroId) throw new Error(`Adventure "${input.adventureId}" has no premade hero for retest.`)

  const tempDir = mkdtempSync(join(tmpdir(), `d20-retest-${input.encounterId}-`))
  const store = new LocalStore(join(tempDir, "adventure.sqlite"), transitionsOf(packs))
  store.acquire()

  const metering = meter()
  const provider = input.provider ?? "claude"
  const gmScratch = input.gmLlm ? undefined : mkdtempSync(join(tmpdir(), "d20-retest-gm-"))
  const playerScratch = input.playerLlm ? undefined : mkdtempSync(join(tmpdir(), "d20-retest-player-"))
  const gmHandle = input.gmLlm
    ? undefined
    : localLlm(
        provider,
        gmScratch!,
        (patch) => applyCharacterUpdates(store.current().characters, patch.characterUpdates),
        true,
        input.model,
        true,
        { onCall: metering.onCall, onSchema: metering.onSchema }
      )
  const playerHandle = input.playerLlm
    ? undefined
    : localLlm(provider, playerScratch!, undefined, true, input.model, true, {
        effort: "low",
        onCall: metering.onCall,
        onSchema: metering.onSchema,
      })

  const gmLlm = input.gmLlm ?? gmHandle!.llm
  const playerLlm = input.playerLlm ?? playerHandle!.llm

  const errors: string[] = []
  const deadContinues: ContinueLocation[] = []
  let rolled = 0
  const recentReplies: string[] = []
  const cleanStats = { pcLineHijacks: 0, stageDrops: 0, drops: [] as string[] }
  const storyMeter: GmMeter = {
    storyClean(stats, by) {
      cleanStats.pcLineHijacks += stats.pcLineHijacks
      cleanStats.stageDrops += stats.stageDrops
      if (stats.drops?.length && cleanStats.drops.length < 50) {
        const order = store.state ? store.current().order : 0
        for (const d of stats.drops) {
          if (cleanStats.drops.length < 50) cleanStats.drops.push(`t${order} [${by.step}] ${d}`)
        }
      }
    },
  }
  const storyLen = () => store.state?.turns.reduce((n, t) => n + t.story.length, 0) ?? 0
  let ended = "step limit"

  try {
    await game(store, packs, gmLlm)({
      kind: "start",
      provider,
      ...(input.model ? { model: input.model } : {}),
      adventure: input.adventureId,
      party: party.map((id) => ({ id, ai: id !== heroId })),
    })

    // Seed prior turns (up to 5 before the target encounter) and worldState from the original save
    const save = store.state!
    const startTurn = save.turns[0]
    const sortedOrig = [...origSave.turns].sort((a, b) => a.order - b.order)
    const firstIdx = sortedOrig.findIndex((t) => t.encounterId === input.encounterId)
    if (firstIdx > 0) {
      const prior = sortedOrig.slice(Math.max(0, firstIdx - 5), firstIdx)
      const copied = prior.map((t, i) => ({ ...t, _id: randomUUID(), adventureId: save.adventure._id, order: i + 1 }))
      startTurn.order = copied.length + 1
      save.turns = [...copied, startTurn]
      const heroes = startTurn.characters.filter((c) => c.type === "pc")
      save.adventure.knowledge = [...(save.adventure.knowledge ?? []), ...namesMetBefore([heroes.map((h) => h.id)], heroes)]
    }
    if (origSave.adventure.worldState) {
      save.adventure.worldState = mergeWorldState(save.adventure.worldState, origSave.adventure.worldState)
    }
    store.save()

    const targetRounds = input.rounds ?? Math.min(4, Math.max(2, input.beforeEncounter?.rounds ?? 3))
    let encounterRounds = 0
    let targetEncounterTurns = 0

    for (let step = 0; step < targetRounds * 5; step++) {
      const state = store.state
      if (!state) break
      if (state.adventure.status === "completed") {
        ended = "completed"
        break
      }
      const turn = store.current()
      if (turn.encounterId !== input.encounterId) {
        ended = `transitioned to ${turn.encounterId}`
        break
      }
      if (targetEncounterTurns >= targetRounds) {
        ended = `retested ${targetRounds} rounds`
        break
      }

      const actor = spotlightActor(turn, state.adventure.spotlight)
      let command: GameCommand
      if (actor && actor.id === heroId && isHumanPc(actor) && actor.rollRequired && actor.rollResult === undefined) {
        const rr = actor.rollRequired
        const two = rr.mode === "advantage" || rr.mode === "disadvantage"
        command = {
          kind: "roll",
          turnId: turn._id,
          characterId: actor.id,
          result: pickPlaytestRoll("persona", input.persona, rolled++),
          ...(two ? { second: pickPlaytestRoll("persona", input.persona, rolled++) } : {}),
        }
      } else if (actor && actor.id === heroId && isHumanPc(actor) && !actor.hasReplied) {
        encounterRounds++
        const { text, target } = await decidePlaytesterTurn(playerLlm, {
          persona: input.persona,
          hero: actor,
          turn,
          recentTurns: state.turns,
          roundsInEncounter: encounterRounds,
          recentReplies,
          premise: retestPack.artifacts.manifest.premise,
        })
        recentReplies.push(text)
        const spot = target?.kind === "hotspot" ? turn.hotspots?.find((h) => h.id === target.id) : undefined
        const npc = target?.kind === "npc" ? turn.characters.find((c) => c.id === target.id) : undefined
        const resolvedTarget = spot
          ? { id: spot.id, kind: spot.kind, label: spot.label }
          : npc
            ? { id: npc.id, kind: "npc" as const, label: npc.name }
            : undefined
        command = { kind: "reply", turnId: turn._id, characterId: actor.id, text, ...(resolvedTarget ? { target: resolvedTarget } : {}) }
      } else if (turn.reaction && turn.reaction.answer === undefined) {
        command = { kind: "react", turnId: turn._id, characterId: turn.reaction.offer.to, take: false }
      } else {
        command = { kind: "continue", turnId: turn._id }
      }

      const location = command.kind === "continue" ? continueLocation(turn, store.state?.turns.at(-2)) : undefined
      const beforeBeats = storyLen()
      const beforeTurnId = turn._id
      try {
        await game(store, packs, gmLlm, { meter: storyMeter })(command)
        const afterBeats = storyLen() - beforeBeats
        const roundEnded = store.state?.turns.at(-1)?._id !== beforeTurnId
        if (roundEnded && turn.encounterId === input.encounterId) targetEncounterTurns++
        if (location && afterBeats === 0 && !store.current().reaction && roundEnded) deadContinues.push(location)
      } catch (err) {
        errors.push(`${command.kind}: ${err instanceof Error ? err.message : String(err)}`)
        store.reload()
        if (errors.length >= 3) {
          ended = "stopped on errors"
          break
        }
      }
    }

    const playedTurns = (store.state?.turns ?? []).filter((t) => t.order >= startTurn.order)
    let judged: JudgeRoundInput[] | undefined
    if (input.judgeFn) {
      judged = await input.judgeFn(input.patchedArtifacts, playedTurns)
    } else if (store.state) {
      const judge = pinnedJudge()
      const roundsToJudge = roundsOf(store.state).filter((r) => r.order >= startTurn.order && r.encounterId === input.encounterId)
      const rawJudged: Judged[] = await judgeRounds(input.patchedArtifacts, roundsToJudge, 3, undefined, judge.provider, judge.model, judge.effort)
      judged = rawJudged.map((j) =>
        "verdict" in j ? { order: j.order, encounterId: j.encounterId, verdict: j.verdict } : { order: j.order, encounterId: j.encounterId, error: j.error }
      )
    }

    const report = buildPlaytestReport({
      runId: `retest-${input.encounterId}-${Date.now()}`,
      adventureId: input.adventureId,
      artifacts: input.patchedArtifacts,
      turns: playedTurns,
      worldState: store.state?.adventure.worldState,
      personaId: input.persona.id,
      ended,
      cleanStats,
      deadContinues,
      errors,
      judged,
    })

    const encounterReport = report.encounters.find((e) => e.encounterId === input.encounterId) ?? null
    const scorecard = scoreEncounter(encounterReport, input.encounterId)
    const metered = metering.report()
    return {
      report,
      encounterReport,
      scorecard,
      errors,
      tokensUsed: meteredFresh(metered),
      callsUsed: metered.calls,
    }
  } finally {
    gmHandle?.close()
    playerHandle?.close()
    store.close()
    if (!input.gmLlm || !input.playerLlm) await flushSessionCleanup()
    rmSync(tempDir, { recursive: true, force: true })
    if (gmScratch) rmSync(gmScratch, { recursive: true, force: true })
    if (playerScratch) rmSync(playerScratch, { recursive: true, force: true })
  }
}

export interface EvaluateContentPatchInput {
  repoDir: string
  adventureId: string
  settingId?: string
  findingId: string
  persona: PlaytestPersona
  patch: EncounterPatch
  beforeEncounter: EncounterPlaytestReport
  saveDbPath: string
  basePack: Pack
  provider?: "claude" | "codex" | "grok" | "antigravity" | "opencode"
  model?: string
  /** Injectable retest runner for deterministic unit tests (defaults to `retestPatchedEncounter`). */
  retestFn?: (args: RetestEncounterInput) => Promise<RetestEncounterOutput>
}

/**
 * Closed-loop apply -> compile-check -> targeted encounter retest -> keep-or-revert step.
 * Always fails closed and restores the exact original encounter markdown bytes on any compiler
 * error, runtime error, new blocker/off-rails fault, or non-improving score.
 */
export async function evaluateAndApplyContentPatch(input: EvaluateContentPatchInput): Promise<PatchAttemptRecord> {
  const beforeScore = scoreEncounter(input.beforeEncounter, input.patch.encounterId)
  const validated = validateEncounterPatchOnSourceTree({
    rootDir: input.repoDir,
    settingId: input.settingId,
    adventureId: input.adventureId,
    patch: input.patch,
  })

  if (!validated.ok || !validated.absPath || !validated.artifacts || validated.originalMarkdown === undefined) {
    return {
      findingId: input.findingId,
      bucket: "adventure-content",
      encounterId: input.patch.encounterId,
      personaId: input.persona.id,
      sourcePath: validated.sourcePath,
      status: "reverted",
      reason: `Validation failed (not written): ${validated.error ?? "unknown validation error"}`,
      beforeScore: beforeScore.score,
      afterScore: beforeScore.score,
      delta: 0,
      patch: input.patch,
      preview: validated.preview,
    }
  }

  try {
    writeValidatedEncounterPatch(validated, input.repoDir, input.adventureId, input.settingId)
  } catch (err) {
    return {
      findingId: input.findingId,
      bucket: "adventure-content",
      encounterId: input.patch.encounterId,
      personaId: input.persona.id,
      sourcePath: validated.sourcePath,
      status: "reverted",
      reason: `Post-write compile failed (reverted): ${err instanceof Error ? err.message : String(err)}`,
      beforeScore: beforeScore.score,
      afterScore: beforeScore.score,
      delta: 0,
      patch: input.patch,
      preview: validated.preview,
    }
  }

  const runRetest = input.retestFn ?? retestPatchedEncounter
  try {
    const retest = await runRetest({
      adventureId: input.adventureId,
      encounterId: input.patch.encounterId,
      persona: input.persona,
      saveDbPath: input.saveDbPath,
      patchedArtifacts: validated.artifacts,
      basePack: input.basePack,
      beforeEncounter: input.beforeEncounter,
      provider: input.provider,
      model: input.model,
    })

    const decision = decideKeepOrRevert(beforeScore, retest.scorecard, { retestErrors: retest.errors })
    if (decision.decision === "revert") {
      revertEncounterMarkdown(validated.absPath, validated.originalMarkdown)
    }

    return {
      findingId: input.findingId,
      bucket: "adventure-content",
      encounterId: input.patch.encounterId,
      personaId: input.persona.id,
      sourcePath: validated.sourcePath,
      status: decision.decision === "keep" ? "kept" : "reverted",
      reason: decision.reason,
      beforeScore: decision.beforeScore,
      afterScore: decision.afterScore,
      delta: decision.delta,
      patch: input.patch,
      preview: validated.preview,
      tokensUsed: retest.tokensUsed,
      callsUsed: retest.callsUsed,
    }
  } catch (err) {
    revertEncounterMarkdown(validated.absPath, validated.originalMarkdown)
    return {
      findingId: input.findingId,
      bucket: "adventure-content",
      encounterId: input.patch.encounterId,
      personaId: input.persona.id,
      sourcePath: validated.sourcePath,
      status: "reverted",
      reason: `Retest threw (reverted): ${err instanceof Error ? err.message : String(err)}`,
      beforeScore: beforeScore.score,
      afterScore: beforeScore.score,
      delta: 0,
      patch: input.patch,
      preview: validated.preview,
    }
  }
}

/**
 * Promotes crystallized scene probes into `scene-probes.json` (snapshotting any seeded save as a
 * durable `.json.gz` under `playtests/` with non-overlapping prior turns) and validates with `eval:check`.
 * Fails closed and reverts `scene-probes.json` + removes any new fixture files if `eval:check` fails.
 */
export function promoteCrystallizedProbes(opts: {
  repoDir: string
  candidates: CrystallizedCandidates
  sceneProbesPath?: string
  playtestsDir?: string
  stamp?: string
  validateFn?: (repoDir: string) => { ok: boolean; error?: string }
}): PromotedProbesResult {
  const scriptsDir = join(opts.repoDir, "apps/desktop/scripts")
  const sceneProbesPath = opts.sceneProbesPath ?? join(scriptsDir, "scene-probes.json")
  const playtestsDir = opts.playtestsDir ?? join(scriptsDir, "playtests")
  const stamp = opts.stamp ?? new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)

  const candidateEntries = Object.entries(opts.candidates.sceneProbes)
  if (!candidateEntries.length) {
    return { promotedSceneIds: [], skippedSceneIds: [], fixturePaths: [], validated: true }
  }

  const originalRaw = existsSync(sceneProbesPath) ? readFileSync(sceneProbesPath, "utf8") : "{}\n"
  const existing = JSON.parse(originalRaw) as Record<string, Record<string, unknown>>
  const nextProbes: Record<string, Record<string, unknown>> = { ...existing }
  const promotedSceneIds: string[] = []
  const skippedSceneIds: string[] = []
  const createdFixtures: string[] = []
  const copiedSaves = new Map<string, { relPath: string; save: Save }>()

  try {
    for (const [id, probe] of candidateEntries) {
      if (id in nextProbes) {
        skippedSceneIds.push(id)
        continue
      }

      let storyField: { save: string; turns: [number, number]; lead?: boolean } | undefined
      if (probe.story) {
        const srcAbs = probe.sourceSaveAbs ?? resolve(dirname(sceneProbesPath), probe.story.save)
        if (existsSync(srcAbs)) {
          let fixture = copiedSaves.get(srcAbs)
          if (!fixture) {
            const save = readSave(srcAbs)
            mkdirSync(playtestsDir, { recursive: true })
            const fixtureName = `${probe.adventure}-climb-${stamp}-${copiedSaves.size + 1}.json.gz`
            const fixtureAbs = join(playtestsDir, fixtureName)
            writeFileSync(fixtureAbs, gzipSync(Buffer.from(JSON.stringify(save))))
            createdFixtures.push(fixtureAbs)
            fixture = { relPath: relative(dirname(sceneProbesPath), fixtureAbs).replaceAll("\\", "/"), save }
            copiedSaves.set(srcAbs, fixture)
          }

          // Guarantee eval:check passes: never include any round of `probe.encounter` itself in `story.turns`
          const [reqStart, reqEnd] = probe.story.turns
          const eligible = fixture.save.turns
            .filter((t) => t.order >= reqStart && t.order <= reqEnd && t.encounterId !== probe.encounter)
            .sort((a, b) => a.order - b.order)
          if (eligible.length > 0) {
            storyField = {
              save: fixture.relPath,
              turns: [eligible[0].order, eligible[eligible.length - 1].order],
              ...(probe.story.lead !== undefined ? { lead: probe.story.lead } : {}),
            }
          }
        }
      }

      nextProbes[id] = {
        adventure: probe.adventure,
        encounter: probe.encounter,
        ...(storyField ? { story: storyField } : {}),
        rounds: probe.rounds,
        replies: probe.replies,
        ...(probe.rolls?.length ? { rolls: probe.rolls } : {}),
      }
      promotedSceneIds.push(id)
    }

    if (!promotedSceneIds.length) {
      return { promotedSceneIds, skippedSceneIds, fixturePaths: [], validated: true }
    }

    const tmp = `${sceneProbesPath}.${process.pid}.tmp`
    writeFileSync(tmp, `${JSON.stringify(nextProbes, null, 2)}\n`, "utf8")
    renameSync(tmp, sceneProbesPath)

    const runValidate =
      opts.validateFn ??
      ((cwd: string) => {
        try {
          execFileSync("pnpm", ["--dir", "apps/desktop", "eval:check"], { cwd, stdio: "pipe", encoding: "utf8" })
          return { ok: true }
        } catch (err) {
          const stderr = err && typeof err === "object" && "stderr" in err ? String(err.stderr) : ""
          const stdout = err && typeof err === "object" && "stdout" in err ? String(err.stdout) : ""
          return { ok: false, error: (stderr || stdout || (err instanceof Error ? err.message : String(err))).trim() }
        }
      })

    const check = runValidate(opts.repoDir)
    if (!check.ok) {
      // Fail closed: restore original scene-probes.json and delete newly created fixtures
      writeFileSync(sceneProbesPath, originalRaw, "utf8")
      for (const f of createdFixtures) rmSync(f, { force: true })
      return {
        promotedSceneIds: [],
        skippedSceneIds: [...skippedSceneIds, ...promotedSceneIds],
        fixturePaths: [],
        validated: false,
        error: `eval:check failed after probe promotion (reverted): ${check.error ?? "unknown error"}`,
      }
    }

    return {
      promotedSceneIds,
      skippedSceneIds,
      fixturePaths: createdFixtures,
      validated: true,
    }
  } catch (err) {
    writeFileSync(sceneProbesPath, originalRaw, "utf8")
    for (const f of createdFixtures) rmSync(f, { force: true })
    return {
      promotedSceneIds: [],
      skippedSceneIds,
      fixturePaths: [],
      validated: false,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * Executes the blind holdout gate (`check:probe --suite holdout --blind --yes`) without ever reading
 * or inspecting holdout files. Reads only aggregate blind summary counts written to `--out`.
 */
export function runHoldoutBlindGate(opts: {
  repoDir: string
  outDir: string
  provider?: string
  model?: string
  execFn?: (cmd: string, args: string[], cwd: string) => { ok: boolean; error?: string }
}): HoldoutGateResult {
  const outPath = join(opts.outDir, "holdout-blind-report.json")
  const args = [
    "--dir",
    "apps/desktop",
    "check:probe",
    "--suite",
    "holdout",
    "--blind",
    "--yes",
    "--out",
    outPath,
    ...(opts.provider ? ["--provider", opts.provider] : []),
    ...(opts.model ? ["--model", opts.model] : []),
  ]
  const run =
    opts.execFn ??
    ((cmd: string, cmdArgs: string[], cwd: string) => {
      try {
        execFileSync(cmd, cmdArgs, { cwd, stdio: "inherit" })
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) }
      }
    })

  const res = run("pnpm", args, opts.repoDir)
  let total: number | undefined
  let passedCount: number | undefined
  let freshTokens: number | undefined
  if (existsSync(outPath)) {
    try {
      const parsed = JSON.parse(readFileSync(outPath, "utf8")) as {
        total?: number
        passed?: number
        fresh?: number
        metered?: { fresh?: number }
      }
      total = parsed.total
      passedCount = parsed.passed
      freshTokens = parsed.metered?.fresh ?? parsed.fresh
    } catch {
      // Ignore malformed report file; rely on exit code
    }
  }
  return {
    executed: true,
    passed: res.ok,
    ...(total !== undefined ? { total } : {}),
    ...(passedCount !== undefined ? { passedCount } : {}),
    ...(freshTokens !== undefined ? { freshTokens } : {}),
    ...(res.error ? { error: res.error } : {}),
  }
}

const meteredFresh = (m?: { tokens?: { input: number; output: number; cacheWrite: number } | null; fresh?: number } | null): number =>
  m?.tokens ? m.tokens.input + m.tokens.output + m.tokens.cacheWrite : (m?.fresh ?? 0)

/** Loads and compiles an adventure pack directly from `repoDir` so on-disk markdown edits take effect immediately. */
function loadPackFromRepo(repoDir: string, adventureId: string, settingId?: string): Pack {
  const all = discoverLocalWikiAdventures(repoDir, { includeInternal: true })
  const def = (settingId ? all.find((d) => d.settingId === settingId && d.planId === adventureId) : undefined) ?? all.find((d) => d.planId === adventureId)
  if (!def) return loadPack(adventureId)
  const files = readDiscoveredAdventureSourceFiles(def, repoDir)
  const artifacts = compileAdventureSourceTree(files, {
    mode: "publish",
    contentVersion: def.contentVersion,
    allowedAssetHosts: def.assetHosts,
  })
  if (artifacts.validationReport.status === "blocked") {
    throw new Error(`${adventureId} source is not publish-valid: ${JSON.stringify(artifacts.validationReport.summary)}`)
  }
  return {
    definition: def,
    artifacts,
    contentRef: {
      source: "published",
      settingId: def.settingId,
      planId: def.planId,
      contentVersion: def.contentVersion,
      contentHash: artifacts.manifest.contentHash,
      versionId: def.versionId,
      schemaVersion: "1",
    },
  } as unknown as Pack
}

/** Formats a concise markdown summary of the climb loop for human review / PR description. */
export function formatClimbReport(state: ClimbLoopState): string {
  const personaList = state.personas?.length ? state.personas : [state.personaId]
  const lines: string[] = [
    `# Climb Loop Report: ${state.adventureId} (${personaList.join(", ")})`,
    "",
    `- **Stop reason:** \`${state.stopReason}\``,
    `- **Rounds run:** ${state.rounds.length} / ${state.config.maxRounds}`,
    `- **Mode:** ${state.applyContent ? "closed-loop (`--apply-content`)" : "observe-only"}`,
    ...(state.worktreePath ? [`- **Isolated worktree:** \`${state.worktreePath}\``] : []),
    "",
    "## Scorecard by Round",
    "",
    "| Round | Score | Clean | Blockers | Majors | Off-Rails | Dead NPC | Repeats | Kept / Reverted | Tokens |",
    "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
  ]
  for (const r of state.rounds) {
    const s = r.scorecard
    const kept = r.proposedFixes.filter((p) => p.status === "kept").length
    const reverted = r.proposedFixes.filter((p) => p.status === "reverted").length
    const patchSummary = kept || reverted ? `${kept} kept / ${reverted} reverted` : "—"
    lines.push(
      `| ${r.round} | ${s.score}/100 | ${s.clean ? "yes" : "no"} | ${s.blockers} | ${s.majors} | ${s.offRailsRounds} | ${s.deadNpcViolations} | ${s.repeats} | ${patchSummary} | ${r.tokensUsed} |`
    )
  }

  const latest = state.rounds.at(-1)
  if (latest) {
    if (latest.scorecard.personaCount > 1) {
      lines.push("", "## Latest Round by Persona", "", "| Persona | Score | Clean | Blockers | Majors | Off-Rails | Repeats |", "| :--- | :---: | :---: | :---: | :---: | :---: | :---: |")
      for (const [pid, sc] of Object.entries(latest.scorecard.byPersona)) {
        lines.push(`| \`${pid}\` | ${sc.score}/100 | ${sc.clean ? "yes" : "no"} | ${sc.blockers} | ${sc.majors} | ${sc.offRailsRounds} | ${sc.repeats} |`)
      }
    }

    lines.push("", "## Prioritized Findings (Latest Round)", "")
    if (!latest.topFindings.length) {
      lines.push("No findings — latest round passed cleanly.")
    } else {
      for (const f of latest.topFindings.slice(0, 12)) {
        lines.push(`- **[${f.bucket} · ${f.severity}]** \`${f.encounterId}\`${f.turn ? ` (turn ${f.turn})` : ""} — **${f.kind}**: ${f.summary}`)
        lines.push(`  - Next step: ${f.suggestedAction}`)
      }
    }

    const allPatches = state.rounds.flatMap((r) => r.proposedFixes.map((fix) => ({ round: r.round, fix })))
    if (allPatches.length) {
      lines.push("", "## Encounter Patches & Engineering Briefs", "")
      for (const { round, fix } of allPatches) {
        const tag = fix.status.toUpperCase()
        if (fix.preview) {
          const scoreNote =
            fix.beforeScore !== undefined && fix.afterScore !== undefined
              ? ` (${fix.beforeScore} -> ${fix.afterScore}, delta ${fix.delta && fix.delta >= 0 ? `+${fix.delta}` : fix.delta ?? 0})`
              : ""
          lines.push(`### Round ${round} · \`${fix.encounterId}\` [${tag}]${scoreNote}`)
          lines.push(`- **Reason:** ${fix.reason}`)
          if (fix.sourcePath) lines.push(`- **File:** \`${fix.sourcePath}\``)
          lines.push(`- **Rationale:** ${fix.preview.rationale}`)
          for (const c of fix.preview.changes) {
            lines.push(`  - \`${c.field}\`: \`${c.before.slice(0, 80)}\` -> \`${c.after.slice(0, 80)}\``)
          }
        } else {
          lines.push(`### Round ${round} · \`${fix.bucket}\` · \`${fix.encounterId}\` [${tag}]`)
          lines.push(`- **Reason:** ${fix.reason}`)
          if (fix.brief) lines.push(fix.brief)
        }
      }
    }

    const promoted = state.rounds.flatMap((r) => r.promotedProbes?.promotedSceneIds ?? [])
    if (promoted.length || latest.promotedProbes?.error) {
      lines.push("", "## Promoted Regression Probes", "")
      if (promoted.length) lines.push(`- Promoted scene probes (validated by \`eval:check\`): ${promoted.map((id) => `\`${id}\``).join(", ")}`)
      if (latest.promotedProbes?.error) lines.push(`- Promotion error: ${latest.promotedProbes.error}`)
    }

    lines.push("", "## Gates (Latest Round)", "")
    lines.push(`- \`@d20/gm-core\` tests: ${latest.gates.gmCoreTests ? "pass" : "fail"}`)
    lines.push(`- \`eval:check\`: ${latest.gates.evalCheck ? "pass" : "fail"}`)
    if (latest.gates.holdoutDetail?.executed) {
      const h = latest.gates.holdoutDetail
      lines.push(`- Blind holdout (\`--suite holdout --blind\`): ${h.passed ? "pass" : "fail"}${h.total !== undefined ? ` (${h.passedCount ?? 0}/${h.total})` : ""}`)
    }
  }
  return `${lines.join("\n")}\n`
}

function runZeroCallGates(cwd: string): { gmCoreTests: boolean; evalCheck: boolean } {
  let gmCoreTests = false
  let evalCheck = false
  try {
    execFileSync("pnpm", ["--filter", "@d20/gm-core", "test"], { cwd, stdio: "ignore" })
    gmCoreTests = true
  } catch {
    gmCoreTests = false
  }
  try {
    execFileSync("pnpm", ["--dir", "apps/desktop", "eval:check"], { cwd, stdio: "ignore" })
    evalCheck = true
  } catch {
    evalCheck = false
  }
  return { gmCoreTests, evalCheck }
}

/** Projects calls and fresh tokens for a climb loop configuration using traced probe/judge averages. */
export function projectClimbCost(opts: {
  personaCount: number
  maxRounds: number
  maxCalls: number
  applyContent: boolean
  gateHoldout: boolean
}): { calls: number; fresh?: number; cached?: number; perRoundCalls: number } {
  // ~14 GM+player calls + ~6 judge calls per persona playthrough, plus ~8 calls per encounter retest if applying content
  const perPersonaPlay = 20
  const perRoundPatchOverhead = opts.applyContent ? 10 : 0
  const perRoundCalls = opts.personaCount * perPersonaPlay + perRoundPatchOverhead
  const holdoutCalls = opts.gateHoldout ? 12 : 0
  const rawCalls = opts.maxRounds * perRoundCalls + holdoutCalls
  const calls = Math.min(opts.maxCalls, rawCalls)
  const perCall = probeCost() ?? judgeCost()
  if (!perCall) return { calls, perRoundCalls }
  return {
    calls,
    fresh: Math.round(calls * perCall.fresh),
    cached: Math.round(calls * perCall.cached),
    perRoundCalls,
  }
}

async function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const adventureId = opt("--adventure")
  if (!adventureId) {
    throw new Error(
      `Usage: climb:loop --adventure <id> [--personas <csv>] [--persona <${PLAYTEST_PERSONA_IDS.join("|")}>] [--rounds 3] [--budget 120000] [--max-calls 60] [--apply-content] [--promote-probes] [--gate-holdout] [--out dir] [--worktree] [--dry-run] [--yes]`
    )
  }

  const personas = parsePersonaBattery(opt("--personas"), opt("--persona"))
  const primaryPersona = personas[0]
  const maxRounds = Math.max(1, Math.min(8, Number(opt("--rounds") ?? 3)))
  const maxTokens = Math.max(10_000, Number(opt("--budget") ?? 150_000))
  const maxCalls = Math.max(10, Number(opt("--max-calls") ?? 80))
  const explicitMaxSteps = opt("--max") ? Math.max(4, Number(opt("--max"))) : undefined
  const provider = (opt("--provider") ?? "claude") as "claude" | "codex" | "grok" | "antigravity" | "opencode"
  const modelName = opt("--model")
  const effort = opt("--effort")
  const useWorktree = argv.includes("--worktree")
  const applyContent = argv.includes("--apply-content")
  const promoteProbes = argv.includes("--promote-probes")
  const gateHoldout = argv.includes("--gate-holdout")
  const dryRun = argv.includes("--dry-run")
  const outDir = opt("--out") ? resolve(opt("--out")!) : mkdtempSync(join(tmpdir(), `d20-climb-${adventureId}-`))
  // Under tight --max-calls budgets, bound steps per persona so all personas + at least one patch/retest fit inside the cap.
  const perPersonaMaxSteps =
    explicitMaxSteps ??
    (maxCalls < personas.length * 35
      ? Math.max(8, Math.min(30, Math.floor((maxCalls - (applyContent ? 14 : 0)) / Math.max(1, personas.length * 1.5))))
      : 30)

  // Validate adventure pack loads cleanly before spending anything.
  const pack = loadPackFromRepo(root, adventureId)
  const config: ClimbStopConfig = { maxRounds, maxTokens, maxCalls, maxStallRounds: 2 }
  const projected = projectClimbCost({
    personaCount: personas.length,
    maxRounds,
    maxCalls,
    applyContent,
    gateHoldout,
  })

  if (dryRun) {
    let branch = "unknown"
    try {
      branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: root, encoding: "utf8" }).trim()
    } catch {
      branch = "unknown"
    }
    const safeToApply = useWorktree || (branch !== "main" && branch !== "master" && branch !== "unknown")
    const gates = runZeroCallGates(root)
    const budgetCheck = checkBudget({ projected, budgetTokens: maxTokens, maxCalls })
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          adventure: adventureId,
          title: pack.artifacts.manifest.title,
          encounters: Object.keys(pack.artifacts.encounters).length,
          personas: personas.map((p) => p.id),
          provider,
          model: modelName ?? null,
          branch,
          worktree: useWorktree,
          applyContent,
          safeToApplyContent: safeToApply,
          promoteProbes,
          gateHoldout,
          config,
          projected: {
            calls: projected.calls,
            perRoundCalls: projected.perRoundCalls,
            freshTokens: projected.fresh ?? null,
            freshFormatted: projected.fresh !== undefined ? formatTokens(projected.fresh) : "untraced",
            cachedTokens: projected.cached ?? null,
          },
          budgetCheck,
          usageLimits: limitLines(),
          outDir,
          preflightGates: gates,
        },
        null,
        2
      )
    )
    return
  }

  let worktreePath: string | undefined
  if (useWorktree) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
    const branch = `climb-${adventureId}-${personas.map((p) => p.id).join("-")}-${stamp}`.slice(0, 60).replace(/-+$/, "")
    const wtScript = join(root, "scripts/wt.sh")
    if (existsSync(wtScript)) {
      execFileSync("sh", [wtScript, "create", "--light", branch], { cwd: root, stdio: "inherit" })
      const slug = branch.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/--+/g, "-").replace(/^-|-$/g, "")
      worktreePath = resolve(dirname(root), `${basename(root)}.worktrees`, slug)
    } else {
      worktreePath = resolve(root, ".worktrees", branch)
      mkdirSync(resolve(root, ".worktrees"), { recursive: true })
      execFileSync("git", ["worktree", "add", "-b", branch, worktreePath, "HEAD"], { cwd: root, stdio: "inherit" })
    }
  }

  const repoDir = worktreePath ?? root
  if (applyContent) {
    assertSafeToApplyContent(repoDir)
  }

  await usageGate(
    `climb loop: up to ${maxRounds} rounds of ${adventureId} (${personas.map((p) => p.id).join(", ")})${applyContent ? " [closed-loop --apply-content]" : ""}${gateHoldout ? " [+holdout]" : ""}, cap ${formatTokens(maxTokens)} tokens / ${maxCalls} calls`,
    projected,
    [],
    { budgetTokens: maxTokens, maxCalls }
  )

  mkdirSync(outDir, { recursive: true })
  const state: ClimbLoopState = {
    adventureId,
    personaId: primaryPersona.id,
    personas: personas.map((p) => p.id),
    applyContent,
    promoteProbes,
    gateHoldout,
    startedAt: Date.now(),
    worktreePath,
    config,
    rounds: [],
    stopReason: "continue",
  }

  const playtestScript = join(repoDir, "apps/desktop/scripts/playtest.ts")
  const scratch = mkdtempSync(join(tmpdir(), "d20-climb-llm-"))
  const editorMeter = meter()
  const editor = localLlm(provider, scratch, undefined, true, modelName, true, {
    effort: "medium",
    onCall: editorMeter.onCall,
    onSchema: editorMeter.onSchema,
  })

  let cumulativeTokens = 0
  let cumulativeCalls = 0

  try {
    for (let round = 1; round <= maxRounds; round++) {
      const roundDir = join(outDir, `round-${round}`)
      mkdirSync(roundDir, { recursive: true })
      console.log(`\n=== Climb Round ${round}/${maxRounds}: ${adventureId} (${personas.map((p) => p.id).join(", ")}) ===`)

      const reportsByPersona: Record<string, PlaytestReport> = {}
      const personaDirs: Record<string, string> = {}
      let roundTokens = 0
      let roundCalls = 0
      const mergedSceneProbes: Record<string, CandidateSceneProbe> = {}
      const mergedCheckProbes: Record<string, CandidateCheckProbe> = {}
      const allFindings: Array<TriagedFinding & { _personaId: PlaytestPersonaId; _report: PlaytestReport; _saveDbPath: string }> = []

      for (const persona of personas) {
        if (cumulativeTokens + roundTokens >= maxTokens || cumulativeCalls + roundCalls >= maxCalls) {
          console.log(`Budget cap reached mid-round before persona "${persona.id}".`)
          break
        }
        const runName = `${adventureId}-${persona.id}`
        console.log(`\n--- Persona: ${persona.id} ---`)
        execFileSync(
          process.execPath,
          [
            ...process.execArgv,
            playtestScript,
            runName,
            "--single",
            "--adventure",
            adventureId,
            "--persona",
            persona.id,
            "--max",
            String(perPersonaMaxSteps),
            "--judge",
            "--provider",
            provider,
            ...(modelName ? ["--model", modelName] : []),
            ...(effort ? ["--effort", effort] : []),
            "--out",
            roundDir,
          ],
          { cwd: repoDir, stdio: "inherit" }
        )

        const subDir = join(roundDir, runName)
        const reportPath = join(subDir, "report.json")
        const summaryPath = join(subDir, "summary.json")
        const saveDbPath = join(subDir, "adventure.sqlite")
        if (!existsSync(reportPath)) throw new Error(`Playtest did not produce ${reportPath}`)

        const report = JSON.parse(readFileSync(reportPath, "utf8")) as PlaytestReport
        const summary = existsSync(summaryPath)
          ? (JSON.parse(readFileSync(summaryPath, "utf8")) as {
              metered?: { calls?: number; fresh?: number; tokens?: { input: number; output: number; cacheWrite: number } | null }
            })
          : {}
        reportsByPersona[persona.id] = report
        personaDirs[persona.id] = subDir
        roundTokens += meteredFresh(summary.metered)
        roundCalls += summary.metered?.calls ?? 0

        const saveRel = relative(join(repoDir, "apps/desktop/scripts"), saveDbPath).replaceAll("\\", "/")
        const cand = crystallizeFailures(report, saveRel, {
          sourceSaveAbs: saveDbPath,
          idPrefix: personas.length > 1 ? persona.id : undefined,
        })
        Object.assign(mergedSceneProbes, cand.sceneProbes)
        Object.assign(mergedCheckProbes, cand.checkProbes)

        for (const f of report.findings) {
          allFindings.push({ ...f, _personaId: persona.id, _report: report, _saveDbPath: saveDbPath })
        }
      }

      const scorecard = aggregateScorecards(reportsByPersona)
      const crystallized: CrystallizedCandidates = { sceneProbes: mergedSceneProbes, checkProbes: mergedCheckProbes }
      writeFileSync(join(roundDir, "candidate-probes.json"), `${JSON.stringify(crystallized, null, 2)}\n`)

      // Rank all findings across the persona battery by strict fix hierarchy
      const rankedWithMeta = [...allFindings].sort((a, b) => {
        const order = triageFindings([a, b])
        return order[0] === a ? -1 : 1
      })
      const topFindings: TriagedFinding[] = rankedWithMeta.map(({ _personaId: _p, _report: _r, _saveDbPath: _s, ...f }) => f)

      const proposedFixes: PatchAttemptRecord[] = []
      const seenEncounter = new Set<string>()
      let currentPack = loadPackFromRepo(repoDir, adventureId)

      for (const f of rankedWithMeta.slice(0, 6)) {
        if (f.bucket === "adventure-content" && !seenEncounter.has(f.encounterId)) {
          seenEncounter.add(f.encounterId)
          const encReport = f._report.encounters.find((e) => e.encounterId === f.encounterId)
          if (!encReport) continue
          if (cumulativeTokens + roundTokens >= maxTokens || cumulativeCalls + roundCalls >= maxCalls) {
            proposedFixes.push({
              findingId: f.id,
              bucket: f.bucket,
              encounterId: f.encounterId,
              personaId: f._personaId,
              status: "brief-only",
              reason: "Skipped patching because round token/call budget cap was reached.",
              brief: `[${f.kind}] ${f.summary}`,
            })
            continue
          }

          const beforeEditor = editorMeter.report()
          try {
            const { patch, preview } = await proposeEncounterFix(editor.llm, currentPack.artifacts, encReport, f.id)
            const afterEditor = editorMeter.report()
            roundTokens += Math.max(0, meteredFresh(afterEditor) - meteredFresh(beforeEditor))
            roundCalls += Math.max(0, afterEditor.calls - beforeEditor.calls)

            if (applyContent) {
              const outcome = await evaluateAndApplyContentPatch({
                repoDir,
                settingId: currentPack.artifacts.manifest.settingId,
                adventureId,
                findingId: f.id,
                persona: getPlaytestPersona(f._personaId),
                patch,
                beforeEncounter: encReport,
                saveDbPath: f._saveDbPath,
                basePack: currentPack,
                provider,
                model: modelName,
              })
              roundTokens += outcome.tokensUsed ?? 0
              roundCalls += outcome.callsUsed ?? 0
              proposedFixes.push(outcome)
              if (outcome.status === "kept") {
                currentPack = loadPackFromRepo(repoDir, adventureId)
                console.log(`  [KEPT] ${f.encounterId}: ${outcome.reason}`)
              } else {
                console.log(`  [REVERTED] ${f.encounterId}: ${outcome.reason}`)
              }
            } else {
              proposedFixes.push({
                findingId: f.id,
                bucket: f.bucket,
                encounterId: f.encounterId,
                personaId: f._personaId,
                status: "proposed-only",
                reason: "Observe-only run (pass --apply-content to patch, retest, and keep/revert).",
                patch,
                preview,
              })
            }
          } catch (err) {
            proposedFixes.push({
              findingId: f.id,
              bucket: f.bucket,
              encounterId: f.encounterId,
              personaId: f._personaId,
              status: "brief-only",
              reason: `Could not auto-draft encounter patch: ${err instanceof Error ? err.message : String(err)}`,
              brief: `Could not auto-draft encounter patch: ${err instanceof Error ? err.message : String(err)}`,
            })
          }
        } else if (f.bucket !== "adventure-content") {
          proposedFixes.push({
            findingId: f.id,
            bucket: f.bucket,
            encounterId: f.encounterId,
            personaId: f._personaId,
            status: "brief-only",
            reason: `Fix hierarchy bucket "${f.bucket}" requires engineering/prompt review rather than encounter markdown patching.`,
            brief: `[${f.kind}] ${f.summary}\nAction: ${f.suggestedAction}`,
          })
        }
      }

      let promotedProbes: PromotedProbesResult | undefined
      if (promoteProbes) {
        promotedProbes = promoteCrystallizedProbes({ repoDir, candidates: crystallized })
        if (promotedProbes.promotedSceneIds.length) {
          console.log(`  Promoted ${promotedProbes.promotedSceneIds.length} scene probe(s) (eval:check passed).`)
        } else if (promotedProbes.error) {
          console.warn(`  Probe promotion reverted: ${promotedProbes.error}`)
        }
      }

      const zeroGates = runZeroCallGates(repoDir)
      const roundResult: ClimbRoundResult = {
        round,
        runDir: roundDir,
        scorecard,
        personaDirs,
        topFindings,
        crystallized,
        proposedFixes,
        ...(promotedProbes ? { promotedProbes } : {}),
        tokensUsed: roundTokens,
        callsUsed: roundCalls,
        gates: { ...zeroGates },
      }
      cumulativeTokens += roundTokens
      cumulativeCalls += roundCalls
      state.rounds.push(roundResult)
      state.stopReason = decideNextStep(state.rounds, config)

      // Run blind holdout gate once stopping (or on final round) if --gate-holdout is requested and budget allows
      if (gateHoldout && (state.stopReason !== "continue" || round === maxRounds)) {
        if (cumulativeTokens < maxTokens && cumulativeCalls < maxCalls) {
          console.log("\n=== Running Blind Holdout Gate (--suite holdout --blind) ===")
          const holdoutDetail = runHoldoutBlindGate({ repoDir, outDir: roundDir, provider, model: modelName })
          roundResult.gates.holdoutBlind = holdoutDetail.passed
          roundResult.gates.holdoutDetail = holdoutDetail
          if (holdoutDetail.freshTokens) {
            roundResult.tokensUsed += holdoutDetail.freshTokens
            cumulativeTokens += holdoutDetail.freshTokens
          }
        } else {
          roundResult.gates.holdoutDetail = {
            executed: false,
            passed: false,
            error: "Skipped blind holdout gate because token/call budget cap was already reached.",
          }
        }
      }

      writeFileSync(join(outDir, "climb-state.json"), `${JSON.stringify(state, null, 2)}\n`)
      writeFileSync(join(outDir, "climb-report.md"), formatClimbReport(state))

      if (state.stopReason !== "continue") {
        console.log(`Climb loop stopped: ${state.stopReason} (score ${scorecard.score}/100)`)
        break
      }
    }
  } finally {
    editor.close()
    await flushSessionCleanup()
    rmSync(scratch, { recursive: true, force: true })
  }
  console.log(`\nReport written to ${join(outDir, "climb-report.md")}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
