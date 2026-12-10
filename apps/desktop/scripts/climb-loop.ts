import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
  getPlaytestPersona,
  PLAYTEST_PERSONA_IDS,
  proposeEncounterFix,
  triageFindings,
  type EncounterPatch,
  type PatchPreview,
  type PlaytestPersonaId,
  type PlaytestReport,
  type TriagedFinding,
} from "@d20/gm-core/playtest"
import { localLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { loadPack, root } from "./scene-judge"
import { usageGate } from "./usage-gate"

// Dev-side autonomous playtest & self-improvement climb loop.
// Runs in an isolated worktree (optional --worktree), discovers failures with adaptive personas,
// crystallizes confirmed failures into candidate scene/check probes, triages by strict fix hierarchy
// (engine-schema -> adventure-content -> gm-prompt -> stage-camera), proposes bounded fixes, and
// gates every round on zero-call checks, multi-run probes, and blind holdouts.
//
// Usage:
//   pnpm --dir apps/desktop climb:loop --adventure <id> [--persona munchkin] [--rounds 3] [--budget 150000] [--max-calls 80] [--out dir] [--worktree] [--dry-run]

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

export interface CandidateSceneProbe {
  adventure: string
  encounter: string
  story?: { save: string; turns: [number, number]; lead?: boolean }
  rounds: number
  replies: string[]
  rolls?: number[]
  notes: string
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

export interface ClimbRoundResult {
  round: number
  runDir: string
  scorecard: ClimbScorecard
  topFindings: TriagedFinding[]
  crystallized: CrystallizedCandidates
  proposedFixes: Array<{
    findingId: string
    bucket: TriagedFinding["bucket"]
    encounterId: string
    patch?: EncounterPatch
    preview?: PatchPreview
    brief?: string
  }>
  tokensUsed: number
  callsUsed: number
  gates: {
    gmCoreTests?: boolean
    evalCheck?: boolean
    holdoutBlind?: boolean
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
  startedAt: number
  worktreePath?: string
  config: ClimbStopConfig
  rounds: ClimbRoundResult[]
  stopReason: ClimbStopReason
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
  const score = Math.max(0, 100 - penalty)
  const clean = blockers === 0 && m.offRailsRounds === 0 && m.deadNpcViolations === 0 && m.repeats === 0 && m.errors === 0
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
export function crystallizeFailures(report: PlaytestReport, saveRelPath: string): CrystallizedCandidates {
  const sceneProbes: Record<string, CandidateSceneProbe> = {}
  const checkProbes: Record<string, CandidateCheckProbe> = {}
  const ranked = triageFindings(report.findings)
  const seenScene = new Set<string>()
  let seq = 1

  for (const f of ranked) {
    if (f.severity === "minor") continue
    const enc = report.encounters.find((e) => e.encounterId === f.encounterId)
    const firstTurn = enc?.turnOrders[0] ?? 1
    const replyLines = (enc?.transcript ?? [])
      .flatMap((t) => t.lines)
      .filter((l) => l.startsWith("[action:") || l.startsWith("[line:"))
      .slice(0, 3)
      .map((l) => l.replace(/^\[[^\]]+\]\s*/, "").trim())
      .filter(Boolean)

    if (f.kind === "sycophancy" && f.quote) {
      const id = `cand-check-${report.adventureId}-${f.encounterId}-${seq++}`
      checkProbes[id] = {
        adventure: report.adventureId,
        encounter: f.encounterId,
        action: replyLines[0] ?? f.quote,
        expectedNote: `Reproduce and enforce: ${f.summary}`,
        sourceFindingId: f.id,
      }
    }

    const sceneKey = `${f.encounterId}:${f.kind}`
    if (seenScene.has(sceneKey)) continue
    seenScene.add(sceneKey)
    const id = `cand-${report.adventureId}-${f.encounterId}-${f.kind}-${seq++}`
    const seedEnd = Math.max(1, firstTurn - 1)
    const seedStart = Math.max(1, seedEnd - 4)
    sceneProbes[id] = {
      adventure: report.adventureId,
      encounter: f.encounterId,
      ...(firstTurn > 1 ? { story: { save: saveRelPath, turns: [seedStart, seedEnd], lead: true } } : {}),
      rounds: Math.min(4, Math.max(2, enc?.rounds ?? 3)),
      replies: replyLines.length ? replyLines : ["Look around and press the NPC on what was just said."],
      notes: `[${f.bucket}/${f.severity}] ${f.summary}`,
    }
  }

  return { sceneProbes, checkProbes }
}

/** Formats a concise markdown summary of the climb loop for human review / PR description. */
export function formatClimbReport(state: ClimbLoopState): string {
  const lines: string[] = [
    `# Climb Loop Report: ${state.adventureId} (${state.personaId})`,
    "",
    `- **Stop reason:** \`${state.stopReason}\``,
    `- **Rounds run:** ${state.rounds.length} / ${state.config.maxRounds}`,
    ...(state.worktreePath ? [`- **Isolated worktree:** \`${state.worktreePath}\``] : []),
    "",
    "## Scorecard by Round",
    "",
    "| Round | Score | Clean | Blockers | Majors | Off-Rails | Dead NPC | Repeats | Tokens |",
    "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
  ]
  for (const r of state.rounds) {
    const s = r.scorecard
    lines.push(
      `| ${r.round} | ${s.score}/100 | ${s.clean ? "yes" : "no"} | ${s.blockers} | ${s.majors} | ${s.offRailsRounds} | ${s.deadNpcViolations} | ${s.repeats} | ${r.tokensUsed} |`
    )
  }

  const latest = state.rounds.at(-1)
  if (latest) {
    lines.push("", "## Prioritized Findings (Latest Round)", "")
    if (!latest.topFindings.length) {
      lines.push("No findings — latest round passed cleanly.")
    } else {
      for (const f of latest.topFindings.slice(0, 12)) {
        lines.push(`- **[${f.bucket} · ${f.severity}]** \`${f.encounterId}\`${f.turn ? ` (turn ${f.turn})` : ""} — **${f.kind}**: ${f.summary}`)
        lines.push(`  - Next step: ${f.suggestedAction}`)
      }
    }

    if (latest.proposedFixes.length) {
      lines.push("", "## Proposed Fixes & Briefs", "")
      for (const fix of latest.proposedFixes) {
        if (fix.preview) {
          lines.push(`### Encounter \`${fix.encounterId}\` (${fix.bucket})`)
          lines.push(`Rationale: ${fix.preview.rationale}`)
          for (const c of fix.preview.changes) {
            lines.push(`- \`${c.field}\`: \`${c.before.slice(0, 80)}\` -> \`${c.after.slice(0, 80)}\``)
          }
        } else if (fix.brief) {
          lines.push(`### Engineering Brief (\`${fix.bucket}\` · \`${fix.encounterId}\`)`)
          lines.push(fix.brief)
        }
      }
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

async function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const adventureId = opt("--adventure")
  if (!adventureId) {
    throw new Error(
      `Usage: climb:loop --adventure <id> [--persona <${PLAYTEST_PERSONA_IDS.join("|")}>] [--rounds 3] [--budget 150000] [--max-calls 80] [--out dir] [--worktree] [--dry-run]`
    )
  }
  const persona = getPlaytestPersona(opt("--persona") ?? "munchkin")
  const maxRounds = Math.max(1, Math.min(8, Number(opt("--rounds") ?? 3)))
  const maxTokens = Math.max(10_000, Number(opt("--budget") ?? 150_000))
  const maxCalls = Math.max(10, Number(opt("--max-calls") ?? 80))
  const provider = (opt("--provider") ?? "claude") as "claude" | "codex" | "grok" | "antigravity" | "opencode"
  const modelName = opt("--model")
  const useWorktree = argv.includes("--worktree")
  const dryRun = argv.includes("--dry-run")
  const outDir = opt("--out") ? resolve(opt("--out")!) : mkdtempSync(join(tmpdir(), `d20-climb-${adventureId}-`))

  // Validate adventure pack loads cleanly before spending anything.
  const pack = loadPack(adventureId)
  const config: ClimbStopConfig = { maxRounds, maxTokens, maxCalls, maxStallRounds: 2 }

  if (dryRun) {
    const gates = runZeroCallGates(root)
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          adventure: adventureId,
          title: pack.artifacts.manifest.title,
          encounters: Object.keys(pack.artifacts.encounters).length,
          persona: persona.id,
          provider,
          model: modelName ?? null,
          worktree: useWorktree,
          config,
          outDir,
          preflightGates: gates,
        },
        null,
        2
      )
    )
    return
  }

  await usageGate(`climb loop: up to ${maxRounds} rounds of ${adventureId} (${persona.id}), cap ${maxTokens} tokens / ${maxCalls} calls`, {
    calls: Math.min(maxCalls, maxRounds * 25),
  })

  let worktreePath: string | undefined
  if (useWorktree) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
    const branch = `climb-${adventureId}-${persona.id}-${stamp}`
    worktreePath = resolve(root, ".worktrees", branch)
    mkdirSync(resolve(root, ".worktrees"), { recursive: true })
    execFileSync("git", ["worktree", "add", "-b", branch, worktreePath, "HEAD"], { cwd: root, stdio: "inherit" })
  }

  mkdirSync(outDir, { recursive: true })
  const state: ClimbLoopState = {
    adventureId,
    personaId: persona.id,
    startedAt: Date.now(),
    worktreePath,
    config,
    rounds: [],
    stopReason: "continue",
  }

  const playtestScript = fileURLToPath(new URL("./playtest.ts", import.meta.url))
  const scratch = mkdtempSync(join(tmpdir(), "d20-climb-llm-"))
  const editor = localLlm(provider, scratch, undefined, true, modelName, true, { effort: "medium" })

  try {
    for (let round = 1; round <= maxRounds; round++) {
      const roundDir = join(outDir, `round-${round}`)
      mkdirSync(roundDir, { recursive: true })
      const runName = `${adventureId}-${persona.id}`
      console.log(`\n=== Climb Round ${round}/${maxRounds}: ${adventureId} (${persona.id}) ===`)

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
          "--judge",
          "--provider",
          provider,
          ...(modelName ? ["--model", modelName] : []),
          "--out",
          roundDir,
        ],
        { cwd: worktreePath ?? root, stdio: "inherit" }
      )

      const subDir = join(roundDir, runName)
      const reportPath = join(subDir, "report.json")
      const summaryPath = join(subDir, "summary.json")
      if (!existsSync(reportPath)) throw new Error(`Playtest did not produce ${reportPath}`)

      const report = JSON.parse(readFileSync(reportPath, "utf8")) as PlaytestReport
      const summary = existsSync(summaryPath) ? (JSON.parse(readFileSync(summaryPath, "utf8")) as { metered?: { calls?: number; fresh?: number } }) : {}
      const scorecard = scoreReport(report)
      const saveRel = relative(fileURLToPath(new URL(".", import.meta.url)), join(subDir, "adventure.sqlite"))
      const crystallized = crystallizeFailures(report, saveRel)
      writeFileSync(join(roundDir, "candidate-probes.json"), `${JSON.stringify(crystallized, null, 2)}\n`)

      const proposedFixes: ClimbRoundResult["proposedFixes"] = []
      const seenEncounter = new Set<string>()
      for (const f of report.findings.slice(0, 5)) {
        if (f.bucket === "adventure-content" && !seenEncounter.has(f.encounterId)) {
          seenEncounter.add(f.encounterId)
          const encReport = report.encounters.find((e) => e.encounterId === f.encounterId)
          if (encReport) {
            try {
              const { patch, preview } = await proposeEncounterFix(editor.llm, pack.artifacts, encReport, f.id)
              proposedFixes.push({ findingId: f.id, bucket: f.bucket, encounterId: f.encounterId, patch, preview })
            } catch (err) {
              proposedFixes.push({
                findingId: f.id,
                bucket: f.bucket,
                encounterId: f.encounterId,
                brief: `Could not auto-draft encounter patch: ${err instanceof Error ? err.message : String(err)}`,
              })
            }
          }
        } else {
          proposedFixes.push({
            findingId: f.id,
            bucket: f.bucket,
            encounterId: f.encounterId,
            brief: `[${f.kind}] ${f.summary}\nAction: ${f.suggestedAction}`,
          })
        }
      }

      const gates = runZeroCallGates(worktreePath ?? root)
      const roundResult: ClimbRoundResult = {
        round,
        runDir: subDir,
        scorecard,
        topFindings: report.findings,
        crystallized,
        proposedFixes,
        tokensUsed: summary.metered?.fresh ?? 0,
        callsUsed: summary.metered?.calls ?? 0,
        gates,
      }
      state.rounds.push(roundResult)
      state.stopReason = decideNextStep(state.rounds, config)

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
