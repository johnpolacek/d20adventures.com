// Pulls production /admin health signals from Convex and S3 without opening the browser.
//
//   pnpm admin:check                # last 7 days of prod telemetry + open feedback
//   pnpm admin:check --days 30      # last 30 days
//   pnpm admin:check --all          # all retained rows
//   pnpm admin:check --errors-only  # hide warning-level playtest errors
//   pnpm admin:check --dev-builds   # include -dev desktop builds
//   pnpm admin:check --json         # machine-readable JSON output
//   pnpm admin:check --dev          # query dev Convex instead of prod

import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { DEV_VERSION_SUFFIX } from "@d20/gm-core/telemetry"
import { listFeedback } from "@/lib/feedback/store"
import { isOpen, refOf, STATUS_LABELS } from "@/lib/feedback/triage"

const execFileAsync = promisify(execFile)

const DAY_MS = 86_400_000
const SEVERITY_RANK: Record<string, number> = { fatal: 0, error: 1, warning: 2 }

type PlaytestErrorDoc = {
  _creationTime: number
  ts?: number
  isSynthetic?: boolean
  sessionId: string
  installationId?: string
  category?: string
  code: string
  severity: string
  fingerprint?: string
  message: string
  source?: string
  adventureId?: string
  encounterId?: string
  assetPath?: string
  appVersion: string
  os: string
  arch?: string
  provider?: string
  model?: string
  recoverable?: boolean
  stack?: string
}

type PlaytestSessionDoc = {
  _creationTime: number
  lastEventAt?: number
  startedAt?: number
  isSynthetic?: boolean
  sessionId: string
  adventureId: string
  status: string
  endReason?: string
  appVersion: string
  os: string
  provider: string
  model?: string
  rounds?: number
  errorCount?: number
  hasTranscript?: boolean
}

type GmJobDoc = {
  _creationTime: number
  adventureId: string
  kind: string
  status?: string
  error?: string
}

type AiBudgetDoc = {
  dailyUsd: number
  updatedAt: number
}

type AiSpendDoc = {
  day: string
  usd: number
  calls: number
  sponsoredUsd?: number
}

type ErrorGroup = {
  fingerprint: string
  severity: string
  code: string
  count: number
  installations: number
  sessions: number
  lastSeenAt: number
  appVersions: string[]
  oses: string[]
  providers: string[]
  adventures: string[]
  assetPath?: string
  sampleMessage: string
  sampleStack?: string
  sampleSessionId: string
}

type FailedJobGroup = {
  kind: string
  error: string
  count: number
  lastAt: number
  adventureIds: string[]
}

const plain = (text: string) => text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, "")
const oneLine = (text: string) => plain(text).replace(/\s+/g, " ").trim()

function parseArgs(argv: string[]) {
  let days = 7
  let all = false
  let json = false
  let errorsOnly = false
  let devBuilds = false
  let dev = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--all") all = true
    else if (arg === "--json") json = true
    else if (arg === "--errors-only") errorsOnly = true
    else if (arg === "--dev-builds") devBuilds = true
    else if (arg === "--dev") dev = true
    else if (arg === "--days") {
      const next = Number(argv[++i])
      if (!Number.isFinite(next) || next < 0) throw new Error("--days expects a non-negative number.")
      days = next
      if (days === 0) all = true
    } else if (arg === "-h" || arg === "--help") {
      console.log("Usage: pnpm admin:check [--days <n>] [--all] [--errors-only] [--dev-builds] [--json] [--dev]")
      process.exit(0)
    } else {
      throw new Error(`Unknown option: ${arg}`)
    }
  }
  return { days, all, json, errorsOnly, devBuilds, dev }
}

const isDevBuild = (version: string | undefined) => Boolean(version?.endsWith(DEV_VERSION_SUFFIX))

async function readConvexTable<T>(table: string, limit: number, prod: boolean): Promise<T[]> {
  const args = ["convex", "data", ...(prod ? ["--prod"] : []), table, "--format", "jsonArray", "--limit", String(limit)]
  const { stdout } = await execFileAsync("npx", args, { maxBuffer: 25 * 1024 * 1024, timeout: 60_000 })
  const trimmed = stdout.trim()
  if (!trimmed || trimmed.startsWith("There are no documents")) return []
  return JSON.parse(trimmed) as T[]
}

function groupErrors(rows: PlaytestErrorDoc[], sinceMs: number, errorsOnly: boolean, devBuilds: boolean): ErrorGroup[] {
  const groups = new Map<
    string,
    {
      fingerprint: string
      severity: string
      code: string
      count: number
      installations: Set<string>
      sessions: Set<string>
      lastSeenAt: number
      appVersions: Set<string>
      oses: Set<string>
      providers: Set<string>
      adventures: Set<string>
      assetPath?: string
      sampleMessage: string
      sampleStack?: string
      sampleSessionId: string
    }
  >()

  for (const row of rows) {
    if (row.isSynthetic) continue
    if (!devBuilds && isDevBuild(row.appVersion)) continue
    const ts = row.ts ?? row._creationTime
    if (ts < sinceMs) continue
    if (errorsOnly && row.severity === "warning") continue

    const key = row.fingerprint || `${row.code}:${row.message}`
    const existing = groups.get(key)
    if (!existing) {
      groups.set(key, {
        fingerprint: key,
        severity: row.severity,
        code: row.code,
        count: 1,
        installations: new Set([row.installationId].filter((v): v is string => Boolean(v))),
        sessions: new Set([row.sessionId].filter(Boolean)),
        lastSeenAt: ts,
        appVersions: new Set([row.appVersion].filter(Boolean)),
        oses: new Set([row.os].filter(Boolean)),
        providers: new Set([row.provider].filter((v): v is string => Boolean(v))),
        adventures: new Set([row.adventureId].filter((v): v is string => Boolean(v))),
        assetPath: row.assetPath,
        sampleMessage: oneLine(row.message).slice(0, 220),
        sampleStack: row.stack ? plain(row.stack).split("\n").slice(0, 3).join("\n") : undefined,
        sampleSessionId: row.sessionId,
      })
    } else {
      existing.count++
      if (row.installationId) existing.installations.add(row.installationId)
      if (row.sessionId) existing.sessions.add(row.sessionId)
      if (row.appVersion) existing.appVersions.add(row.appVersion)
      if (row.os) existing.oses.add(row.os)
      if (row.provider) existing.providers.add(row.provider)
      if (row.adventureId) existing.adventures.add(row.adventureId)
      if ((SEVERITY_RANK[row.severity] ?? 9) < (SEVERITY_RANK[existing.severity] ?? 9)) {
        existing.severity = row.severity
      }
      if (ts > existing.lastSeenAt) {
        existing.lastSeenAt = ts
        existing.sampleMessage = oneLine(row.message).slice(0, 220)
        existing.sampleSessionId = row.sessionId
        if (row.assetPath) existing.assetPath = row.assetPath
        if (row.stack) existing.sampleStack = plain(row.stack).split("\n").slice(0, 3).join("\n")
      }
    }
  }

  return [...groups.values()]
    .map((g) => ({
      fingerprint: g.fingerprint,
      severity: g.severity,
      code: g.code,
      count: g.count,
      installations: g.installations.size,
      sessions: g.sessions.size,
      lastSeenAt: g.lastSeenAt,
      appVersions: [...g.appVersions].sort(),
      oses: [...g.oses].sort(),
      providers: [...g.providers].sort(),
      adventures: [...g.adventures].sort(),
      assetPath: g.assetPath,
      sampleMessage: g.sampleMessage,
      sampleStack: g.sampleStack,
      sampleSessionId: g.sampleSessionId,
    }))
    .sort((a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9) || b.count - a.count || b.lastSeenAt - a.lastSeenAt)
}

function groupFailedJobs(rows: GmJobDoc[], sinceMs: number): FailedJobGroup[] {
  const groups = new Map<string, { kind: string; error: string; count: number; lastAt: number; adventureIds: Set<string> }>()
  for (const row of rows) {
    if (row._creationTime < sinceMs) continue
    if (row.status !== "failed" && !row.error) continue
    const err = oneLine(row.error ?? "unknown error").slice(0, 200)
    const key = `${row.kind}:${err}`
    const existing = groups.get(key)
    if (!existing) {
      groups.set(key, { kind: row.kind, error: err, count: 1, lastAt: row._creationTime, adventureIds: new Set([row.adventureId]) })
    } else {
      existing.count++
      existing.adventureIds.add(row.adventureId)
      if (row._creationTime > existing.lastAt) existing.lastAt = row._creationTime
    }
  }
  return [...groups.values()]
    .map((g) => ({ kind: g.kind, error: g.error, count: g.count, lastAt: g.lastAt, adventureIds: [...g.adventureIds] }))
    .sort((a, b) => b.lastAt - a.lastAt)
}

function ago(ms: number, now: number): string {
  const mins = Math.max(0, Math.round((now - ms) / 60_000))
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 48) return `${hrs}h ago`
  return `${Math.round(hrs / 24)}d ago`
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const now = Date.now()
  const sinceMs = opts.all ? 0 : now - opts.days * DAY_MS
  const prod = !opts.dev

  const [errorsRaw, sessionsRaw, jobsRaw, budgetRaw, spendRaw, feedbackRaw] = await Promise.all([
    readConvexTable<PlaytestErrorDoc>("playtestErrors", 500, prod),
    readConvexTable<PlaytestSessionDoc>("playtestSessions", 200, prod),
    readConvexTable<GmJobDoc>("gmJobs", 200, prod),
    readConvexTable<AiBudgetDoc>("aiBudget", 5, prod),
    readConvexTable<AiSpendDoc>("aiSpend", 7, prod),
    listFeedback(1000).catch((err) => {
      console.error(`[admin:check] feedback unavailable: ${err instanceof Error ? err.message : String(err)}`)
      return null
    }),
  ])

  const errorGroups = groupErrors(errorsRaw, sinceMs, opts.errorsOnly, opts.devBuilds)
  const sessions = sessionsRaw.filter(
    (s) => !s.isSynthetic && (opts.devBuilds || !isDevBuild(s.appVersion)) && (s.lastEventAt ?? s._creationTime) >= sinceMs
  )
  const playSessions = sessions.filter((s) => !s.sessionId.startsWith("diag_"))
  const diagSessions = sessions.filter((s) => s.sessionId.startsWith("diag_"))
  const interruptedSessions = playSessions.filter((s) => s.status === "interrupted")
  const errorSessions = playSessions.filter((s) => (s.errorCount ?? 0) > 0)
  const failedJobs = groupFailedJobs(jobsRaw, sinceMs)

  const dailyLimitUsd = budgetRaw[0]?.dailyUsd ?? null
  const todayUtc = new Date(now).toISOString().slice(0, 10)
  const todaySpend = spendRaw.find((s) => s.day === todayUtc) ?? spendRaw[0] ?? null
  const budgetPct = dailyLimitUsd && todaySpend && dailyLimitUsd > 0 ? Math.round((todaySpend.usd / dailyLimitUsd) * 100) : null

  const openFeedback = feedbackRaw
    ? feedbackRaw
        .filter((n) => isOpen(n.triage.status))
        .map((n) => ({
          ref: refOf(n.id),
          day: new Date(n.createdAt).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }),
          status: n.triage.status,
          statusLabel: STATUS_LABELS[n.triage.status],
          source: n.source,
          type: n.triage.type ?? null,
          severity: n.triage.severity ?? null,
          summary: n.triage.summary ? oneLine(n.triage.summary) : null,
          reason: n.triage.reason ? oneLine(n.triage.reason) : null,
        }))
    : null

  const report = {
    checkedAt: new Date(now).toISOString(),
    target: prod ? "prod" : "dev",
    windowDays: opts.all ? null : opts.days,
    playtesting: {
      sessions: playSessions.length,
      diagSessions: diagSessions.length,
      completed: playSessions.filter((s) => s.status === "completed").length,
      interrupted: interruptedSessions.length,
      withErrors: errorSessions.length,
      errorGroups,
    },
    hostedGames: {
      failedJobs,
    },
    aiBudget: {
      day: todaySpend?.day ?? todayUtc,
      usd: todaySpend?.usd ?? 0,
      calls: todaySpend?.calls ?? 0,
      dailyLimitUsd,
      pctOfLimit: budgetPct,
      alert: budgetPct !== null && budgetPct >= 80,
    },
    feedback: {
      open: openFeedback,
    },
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
    return
  }

  const label = opts.all ? "all time" : `last ${opts.days}d`
  console.log(`=== D20 Admin Health (${report.target}, ${label}) ===`)
  console.log("")

  // 1. Playtesting errors
  const fatalOrError = errorGroups.filter((g) => g.severity === "fatal" || g.severity === "error")
  const warnings = errorGroups.filter((g) => g.severity === "warning")
  console.log(
    `Playtesting: ${playSessions.length} play sessions (${report.playtesting.completed} completed, ${interruptedSessions.length} interrupted, ${errorSessions.length} w/ errors; ${diagSessions.length} diag)`
  )
  if (fatalOrError.length === 0) {
    console.log("  Errors/Fatal: none")
  } else {
    console.log(`  Errors/Fatal (${fatalOrError.length} fingerprints):`)
    for (const g of fatalOrError) {
      console.log(
        `    [${g.severity.toUpperCase()}] ${g.count}x ${g.code} (${g.installations} inst · ${g.sessions} sess · ${g.appVersions.join(",")} ${g.oses.join(",")} · ${ago(g.lastSeenAt, now)})`
      )
      console.log(`      ${g.sampleMessage}`)
      console.log(`      session=${g.sampleSessionId}${g.assetPath ? ` asset=${g.assetPath}` : ""}`)
    }
  }
  if (!opts.errorsOnly) {
    if (warnings.length === 0) {
      console.log("  Warnings: none")
    } else {
      console.log(`  Warnings (${warnings.length} fingerprints):`)
      for (const g of warnings.slice(0, 20)) {
        console.log(
          `    [WARN] ${g.count}x ${g.code} (${g.installations} inst · ${g.sessions} sess · ${g.appVersions.join(",")} ${g.oses.join(",")} · ${ago(g.lastSeenAt, now)}) ${g.sampleMessage}`
        )
      }
      if (warnings.length > 20) console.log(`    ... and ${warnings.length - 20} more warning fingerprints`)
    }
  }

  console.log("")
  // 2. Hosted games
  if (failedJobs.length === 0) {
    console.log("Hosted Games (gmJobs): 0 failed jobs")
  } else {
    console.log(`Hosted Games (gmJobs): ${failedJobs.length} failed job patterns`)
    for (const j of failedJobs) {
      console.log(`  ${j.count}x ${j.kind} (${ago(j.lastAt, now)}): ${j.error}`)
    }
  }

  console.log("")
  // 3. AI Budget
  const spendStr = `$${report.aiBudget.usd.toFixed(2)}`
  const limitStr = dailyLimitUsd !== null ? `$${dailyLimitUsd.toFixed(2)}` : "unset"
  const pctStr = budgetPct !== null ? ` (${budgetPct}%)` : ""
  console.log(`AI Budget (${report.aiBudget.day}): ${spendStr} / ${limitStr}${pctStr} · ${report.aiBudget.calls} calls${report.aiBudget.alert ? " [ALERT >= 80%]" : ""}`)

  console.log("")
  // 4. Open Feedback (assessed summaries only — player words stay behind pnpm feedback)
  if (!openFeedback) {
    console.log("Player Feedback: unavailable")
  } else if (openFeedback.length === 0) {
    console.log("Player Feedback: 0 open notes")
  } else {
    console.log(`Player Feedback (${openFeedback.length} open — hold for approval):`)
    for (const n of openFeedback) {
      const meta = [n.statusLabel, n.source, n.type, n.severity && `${n.severity} sev`].filter(Boolean).join(", ")
      console.log(`  ${n.ref} (${n.day}) [${meta}] ${n.summary ?? "Not assessed yet"}`)
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exitCode = 1
})
