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
  userId?: string
  status?: string
  error?: string
}

type HostRequestDoc = {
  userId: string
  player: string
  characterId: string
  name: string
  kind?: string
  status: string
  at: number
}

type AdventureDoc = {
  _id: string
  _creationTime: number
  planId: string
  settingId: string
  ownerId: string
  title?: string
  status?: string
  currentEncounterId?: string
  playerIds: string[]
  createdAt?: number
  updatedAt?: number
  host?: {
    userId: string
    deviceId: string
    seenAt?: number
    open?: number
    flex?: boolean
    seats?: Array<{ id: string; name: string }>
    requests?: HostRequestDoc[]
  }
}

type TurnDoc = {
  _id: string
  _creationTime: number
  adventureId: string
  encounterId?: string
  order?: number
}

type MailingListDoc = {
  _creationTime: number
  userId: string
  createdAt?: number
}

type EntitlementDoc = {
  _creationTime: number
  userId: string
  adventureId: string
  source: string
  createdAt?: number
}

type DemoSponsorDoc = {
  _creationTime: number
  userId?: string
  displayName: string
  status: string
  paidCents: number
  createdAt?: number
}

type UserTokenLedgerDoc = {
  _creationTime: number
  userId: string
  lastTokenUpdate?: number
}

type DeviceDoc = {
  _id: string
  _creationTime: number
  userId: string
  name: string
  createdAt: number
  lastSeenAt?: number
  revokedAt?: number
}

type DeviceLinkDoc = {
  _creationTime: number
  userCode: string
  deviceName: string
  userId?: string
  createdAt: number
  approvedAt?: number
}

type HostProfileDoc = {
  _creationTime: number
  userId: string
  handle: string
  displayName: string
  schedule?: string
  updatedAt: number
}

type HostPresenceDoc = {
  adventureId: string
  seenAt: number
}

type TurnWatchDoc = {
  adventureId: string
  userId: string
  admin?: boolean
  createdAt: number
}

type ShareLinkVisitDoc = {
  day: string
  kind: "host_profile" | "invite_lobby" | "invite_play"
  target: string
  planId?: string
  hostUserId?: string
  seat?: string
  visits: number
  signedInVisits: number
  guestVisits: number
  lastReferrer?: string
  lastVisitedAt: number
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

  const [
    errorsRaw,
    sessionsRaw,
    jobsRaw,
    budgetRaw,
    spendRaw,
    feedbackRaw,
    adventuresRaw,
    devicesRaw,
    deviceLinksRaw,
    hostProfilesRaw,
    hostPresenceRaw,
    turnWatchesRaw,
    shareLinkVisitsRaw,
    turnsRaw,
    mailingListRaw,
    entitlementsRaw,
    sponsorsRaw,
    ledgersRaw,
  ] = await Promise.all([
    readConvexTable<PlaytestErrorDoc>("playtestErrors", 500, prod),
    readConvexTable<PlaytestSessionDoc>("playtestSessions", 200, prod),
    readConvexTable<GmJobDoc>("gmJobs", 200, prod),
    readConvexTable<AiBudgetDoc>("aiBudget", 5, prod),
    readConvexTable<AiSpendDoc>("aiSpend", 7, prod),
    listFeedback(1000).catch((err) => {
      console.error(`[admin:check] feedback unavailable: ${err instanceof Error ? err.message : String(err)}`)
      return null
    }),
    readConvexTable<AdventureDoc>("adventures", 500, prod),
    readConvexTable<DeviceDoc>("devices", 200, prod),
    readConvexTable<DeviceLinkDoc>("deviceLinks", 100, prod),
    readConvexTable<HostProfileDoc>("hostProfiles", 200, prod),
    readConvexTable<HostPresenceDoc>("hostPresence", 200, prod),
    readConvexTable<TurnWatchDoc>("turnWatches", 200, prod),
    readConvexTable<ShareLinkVisitDoc>("shareLinkVisits", 200, prod).catch(() => []),
    readConvexTable<TurnDoc>("turns", 500, prod).catch(() => []),
    readConvexTable<MailingListDoc>("mailing_list_subscriptions", 200, prod).catch(() => []),
    readConvexTable<EntitlementDoc>("entitlements", 200, prod).catch(() => []),
    readConvexTable<DemoSponsorDoc>("demoSponsors", 100, prod).catch(() => []),
    readConvexTable<UserTokenLedgerDoc>("userTokenLedger", 300, prod).catch(() => []),
  ])

  const selfUserIds = new Set(
    (process.env.ADMIN_USER_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  )
  const deviceById = new Map(devicesRaw.map((d) => [d._id, d]))
  const devicesByUser = new Map<string, string[]>()
  for (const d of devicesRaw) {
    const list = devicesByUser.get(d.userId) ?? []
    list.push(d.name)
    devicesByUser.set(d.userId, list)
    if (/^Johns-/i.test(d.name)) selfUserIds.add(d.userId)
  }
  const isSelfUser = (userId: string) => selfUserIds.has(userId)

  const presenceByAdv = new Map(hostPresenceRaw.map((p) => [p.adventureId, p.seenAt]))
  const adventureById = new Map(adventuresRaw.map((a) => [a._id, a]))

  const hostedGames = adventuresRaw
    .filter((a) => Boolean(a.host))
    .map((a) => {
      const host = a.host!
      const hostUserId = host.userId || a.ownerId
      const guests = (a.playerIds ?? []).filter((id) => id !== hostUserId)
      const requests = (host.requests ?? []).map((r) => ({
        userId: r.userId,
        player: r.player,
        heroName: r.name,
        kind: r.kind ?? "open",
        status: r.status,
        at: r.at,
      }))
      const deviceName = deviceById.get(host.deviceId)?.name ?? devicesByUser.get(hostUserId)?.[0] ?? null
      return {
        adventureId: a._id,
        planId: a.planId,
        status: a.status ?? "unknown",
        hostUserId,
        isSelf: isSelfUser(hostUserId),
        deviceName,
        createdAt: a.createdAt ?? a._creationTime,
        updatedAt: a.updatedAt ?? a._creationTime,
        lastSeenAt: presenceByAdv.get(a._id) ?? host.seenAt ?? null,
        openSeats: host.open ?? 0,
        heldSeats: host.seats?.length ?? 0,
        guestUserIds: guests,
        requests,
      }
    })
    .sort((a, b) => b.updatedAt - a.updatedAt)

  const externalDevices = devicesRaw
    .filter((d) => !d.revokedAt && !isSelfUser(d.userId))
    .map((d) => ({
      userId: d.userId,
      name: d.name,
      createdAt: d.createdAt,
      lastSeenAt: d.lastSeenAt ?? d.createdAt,
    }))
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)

  const pendingDeviceLinks = deviceLinksRaw
    .filter((l) => !l.approvedAt && l.createdAt >= sinceMs)
    .map((l) => ({
      deviceName: l.deviceName,
      createdAt: l.createdAt,
    }))
    .sort((a, b) => b.createdAt - a.createdAt)

  const shareLinks = {
    hostProfiles: hostProfilesRaw
      .map((p) => ({
        handle: p.handle,
        displayName: p.displayName,
        userId: p.userId,
        isSelf: isSelfUser(p.userId),
        schedule: p.schedule ?? null,
        updatedAt: p.updatedAt,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt),
    inviteActivity: hostedGames
      .filter((g) => g.guestUserIds.length > 0 || g.requests.length > 0)
      .map((g) => ({
        adventureId: g.adventureId,
        planId: g.planId,
        hostUserId: g.hostUserId,
        isSelfHost: g.isSelf,
        guestUserIds: g.guestUserIds,
        requests: g.requests,
        updatedAt: g.updatedAt,
      })),
    spectatorWatches: turnWatchesRaw
      .filter((w) => {
        if (w.admin) return false
        const adv = adventureById.get(w.adventureId)
        return adv ? adv.ownerId !== w.userId && adv.host?.userId !== w.userId : false
      })
      .map((w) => ({
        adventureId: w.adventureId,
        planId: adventureById.get(w.adventureId)?.planId ?? null,
        userId: w.userId,
        createdAt: w.createdAt,
      })),
    visits: shareLinkVisitsRaw
      .filter((v) => v.lastVisitedAt >= sinceMs)
      .map((v) => ({
        day: v.day,
        kind: v.kind,
        target: v.target,
        planId: v.planId ?? null,
        hostUserId: v.hostUserId ?? null,
        isSelfHost: v.hostUserId ? isSelfUser(v.hostUserId) : false,
        seat: v.seat ?? null,
        visits: v.visits,
        signedInVisits: v.signedInVisits,
        guestVisits: v.guestVisits,
        lastReferrer: v.lastReferrer ?? null,
        lastVisitedAt: v.lastVisitedAt,
      }))
      .sort((a, b) => b.lastVisitedAt - a.lastVisitedAt),
  }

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

  const last24hMs = now - DAY_MS
  const demoAdventures = adventuresRaw.filter((a) => !a.host)
  const externalDemo = demoAdventures.filter((a) => !isSelfUser(a.ownerId))
  const summarizeDemo = (list: AdventureDoc[]) => ({
    count: list.length,
    players: new Set(list.map((a) => a.ownerId)).size,
    completed: list.filter((a) => a.status === "completed").length,
  })
  const demoInWindow = externalDemo.filter((a) => (a.createdAt ?? a._creationTime) >= sinceMs)
  const demoLast24h = externalDemo.filter((a) => (a.createdAt ?? a._creationTime) >= last24hMs)
  const selfDemoInWindow = demoAdventures.filter((a) => isSelfUser(a.ownerId) && (a.createdAt ?? a._creationTime) >= sinceMs).length

  // Per-user activity summary (external users only)
  const turnsByAdventure = new Map<string, TurnDoc[]>()
  for (const t of turnsRaw) {
    const list = turnsByAdventure.get(t.adventureId) ?? []
    list.push(t)
    turnsByAdventure.set(t.adventureId, list)
  }

  type UserActivityAcc = {
    userId: string
    firstSeenAt: number
    lastActiveAt: number
    demoGames: Array<{ planId: string; status: string; encounter: string | null; turns: number; createdAt: number }>
    hostedGames: number
    guestGames: number
    devices: string[]
    hostHandle: string | null
    subscribed: boolean
    entitlements: string[]
    sponsored: boolean
  }
  const usersMap = new Map<string, UserActivityAcc>()
  const touchUser = (userId: string, ts: number): UserActivityAcc | null => {
    if (!userId || isSelfUser(userId)) return null
    let acc = usersMap.get(userId)
    if (!acc) {
      acc = {
        userId,
        firstSeenAt: ts,
        lastActiveAt: ts,
        demoGames: [],
        hostedGames: 0,
        guestGames: 0,
        devices: [],
        hostHandle: null,
        subscribed: false,
        entitlements: [],
        sponsored: false,
      }
      usersMap.set(userId, acc)
    } else {
      if (ts < acc.firstSeenAt) acc.firstSeenAt = ts
      if (ts > acc.lastActiveAt) acc.lastActiveAt = ts
    }
    return acc
  }

  for (const l of ledgersRaw) {
    touchUser(l.userId, l._creationTime)
    if (l.lastTokenUpdate) touchUser(l.userId, l.lastTokenUpdate)
  }
  for (const a of adventuresRaw) {
    const created = a.createdAt ?? a._creationTime
    const updated = a.updatedAt ?? created
    const advTurns = turnsByAdventure.get(a._id) ?? []
    const lastTurn = advTurns.reduce<TurnDoc | null>((best, t) => (!best || (t.order ?? 0) > (best.order ?? 0) ? t : best), null)
    if (a.host) {
      const hostId = a.host.userId || a.ownerId
      const hostAcc = touchUser(hostId, created)
      if (hostAcc) {
        if (updated > hostAcc.lastActiveAt) hostAcc.lastActiveAt = updated
        if (created >= sinceMs || updated >= sinceMs) hostAcc.hostedGames++
      }
      for (const pid of a.playerIds ?? []) {
        if (pid === hostId) continue
        const guestAcc = touchUser(pid, created)
        if (guestAcc && (created >= sinceMs || updated >= sinceMs)) guestAcc.guestGames++
      }
    } else {
      const acc = touchUser(a.ownerId, created)
      if (acc) {
        if (updated > acc.lastActiveAt) acc.lastActiveAt = updated
        if (created >= sinceMs || updated >= sinceMs) {
          acc.demoGames.push({
            planId: a.planId,
            status: a.status ?? "active",
            encounter: a.currentEncounterId ?? lastTurn?.encounterId ?? null,
            turns: advTurns.length,
            createdAt: created,
          })
        }
      }
    }
  }
  for (const d of devicesRaw) {
    const acc = touchUser(d.userId, d.createdAt)
    if (acc) {
      const seen = d.lastSeenAt ?? d.createdAt
      if (seen > acc.lastActiveAt) acc.lastActiveAt = seen
      if (!d.revokedAt) acc.devices.push(d.name)
    }
  }
  for (const p of hostProfilesRaw) {
    const acc = touchUser(p.userId, p._creationTime)
    if (acc) {
      if (p.updatedAt > acc.lastActiveAt) acc.lastActiveAt = p.updatedAt
      acc.hostHandle = p.handle
    }
  }
  for (const s of mailingListRaw) {
    const ts = s.createdAt ?? s._creationTime
    const acc = touchUser(s.userId, ts)
    if (acc) acc.subscribed = true
  }
  for (const e of entitlementsRaw) {
    const ts = e.createdAt ?? e._creationTime
    const acc = touchUser(e.userId, ts)
    if (acc) acc.entitlements.push(e.adventureId)
  }
  for (const sp of sponsorsRaw) {
    if (!sp.userId) continue
    const ts = sp.createdAt ?? sp._creationTime
    const acc = touchUser(sp.userId, ts)
    if (acc) acc.sponsored = true
  }

  const activeUsersInWindow = [...usersMap.values()]
    .filter((u) => u.lastActiveAt >= sinceMs)
    .map((u) => {
      const actions: string[] = []
      if (u.demoGames.length > 0) {
        const totalTurns = u.demoGames.reduce((sum, g) => sum + g.turns, 0)
        const completed = u.demoGames.filter((g) => g.status === "completed").length
        const latest = u.demoGames.sort((a, b) => b.createdAt - a.createdAt)[0]
        const detail = [
          `${totalTurns} ${totalTurns === 1 ? "turn" : "turns"}`,
          completed > 0 ? `${completed} completed` : latest?.encounter ? `at ${latest.encounter}` : null,
        ]
          .filter(Boolean)
          .join(", ")
        actions.push(`${u.demoGames.length} demo ${u.demoGames.length === 1 ? "game" : "games"} (${detail})`)
      }
      if (u.hostedGames > 0) actions.push(`hosted ${u.hostedGames} ${u.hostedGames === 1 ? "game" : "games"}`)
      if (u.guestGames > 0) actions.push(`joined ${u.guestGames} hosted ${u.guestGames === 1 ? "game" : "games"}`)
      if (u.devices.length > 0) actions.push(`linked ${u.devices.join(", ")}`)
      if (u.hostHandle) actions.push(`created /@${u.hostHandle}`)
      if (u.entitlements.length > 0) actions.push(`unlocked ${u.entitlements.join(", ")}`)
      if (u.sponsored) actions.push("sponsored demo")
      if (u.subscribed) actions.push("joined mailing list")
      if (actions.length === 0) actions.push("signed in / initialized account")
      return {
        userId: u.userId,
        isNew24h: u.firstSeenAt >= last24hMs,
        isNewInWindow: u.firstSeenAt >= sinceMs,
        firstSeenAt: u.firstSeenAt,
        lastActiveAt: u.lastActiveAt,
        summary: actions.join(" · "),
      }
    })
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt)

  const newUsers24h = activeUsersInWindow.filter((u) => u.isNew24h).length
  const newUsersInWindow = activeUsersInWindow.filter((u) => u.isNewInWindow).length

  const report = {
    checkedAt: new Date(now).toISOString(),
    target: prod ? "prod" : "dev",
    windowDays: opts.all ? null : opts.days,
    demoGames: {
      last24h: summarizeDemo(demoLast24h),
      inWindow: summarizeDemo(demoInWindow),
      selfInWindow: selfDemoInWindow,
      totalRetained: externalDemo.length,
    },
    userActivity: {
      new24h: newUsers24h,
      newInWindow: newUsersInWindow,
      activeInWindow: activeUsersInWindow.length,
      users: activeUsersInWindow,
    },
    playtesting: {
      sessions: playSessions.length,
      diagSessions: diagSessions.length,
      completed: playSessions.filter((s) => s.status === "completed").length,
      interrupted: interruptedSessions.length,
      withErrors: errorSessions.length,
      errorGroups,
    },
    hostedGames: {
      externalHosted: hostedGames.filter((g) => !g.isSelf),
      selfHosted: hostedGames.filter((g) => g.isSelf),
      externalDevices,
      pendingDeviceLinks,
      failedJobs,
    },
    shareLinks,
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
  // 2. Hosted games & external hosts
  const extHosted = report.hostedGames.externalHosted
  const selfHosted = report.hostedGames.selfHosted
  console.log(
    `Hosted Games: ${extHosted.length} external, ${selfHosted.length} self · ${externalDevices.length} external linked devices · ${failedJobs.length} failed job patterns`
  )
  for (const g of extHosted) {
    const seen = g.lastSeenAt ? ` · seen ${ago(g.lastSeenAt, now)}` : ""
    console.log(
      `  [EXTERNAL HOST] ${g.planId} (${g.status}) by ${g.hostUserId}${g.deviceName ? ` (${g.deviceName})` : ""} · ${g.guestUserIds.length} guests · ${g.requests.length} requests · updated ${ago(g.updatedAt, now)}${seen}`
    )
  }
  for (const d of externalDevices) {
    console.log(`  [DEVICE] ${d.name} (${d.userId}) · linked ${ago(d.createdAt, now)} · last seen ${ago(d.lastSeenAt, now)}`)
  }
  for (const l of pendingDeviceLinks) {
    console.log(`  [PENDING LINK] ${l.deviceName} · requested ${ago(l.createdAt, now)} (not approved)`)
  }
  for (const j of failedJobs) {
    console.log(`  [FAILED JOB] ${j.count}x ${j.kind} (${ago(j.lastAt, now)}): ${j.error}`)
  }

  console.log("")
  // 3. Share & invite links
  const { hostProfiles, inviteActivity, spectatorWatches, visits } = report.shareLinks
  const totalLinkVisits = visits.reduce((sum, v) => sum + v.visits, 0)
  const totalGuestVisits = visits.reduce((sum, v) => sum + v.guestVisits, 0)
  console.log(
    `Share & Invite Links: ${hostProfiles.length} host /@handle profiles · ${inviteActivity.length} hosted games w/ guest joins or requests · ${spectatorWatches.length} guest watches · ${totalLinkVisits} link visits (${totalGuestVisits} guest)`
  )
  for (const p of hostProfiles) {
    console.log(
      `  [/@${p.handle}] ${p.displayName} (${p.isSelf ? "self" : "external"} · ${p.userId}) · updated ${ago(p.updatedAt, now)}`
    )
  }
  for (const inv of inviteActivity) {
    const reqSummary = inv.requests.map((r) => `${r.player} as ${r.heroName} [${r.status}/${r.kind}]`).join(", ")
    console.log(
      `  [INVITE] ${inv.planId} (${inv.adventureId}, ${inv.isSelfHost ? "self" : "external"} host): ${inv.guestUserIds.length} guests${reqSummary ? ` · requests: ${reqSummary}` : ""}`
    )
  }
  for (const w of spectatorWatches) {
    console.log(`  [WATCH] ${w.planId ?? w.adventureId} watched by ${w.userId} (${ago(w.createdAt, now)})`)
  }
  for (const v of visits.slice(0, 20)) {
    const label = v.kind === "host_profile" ? `/@${v.target}` : `${v.planId ?? "hosted"} (${v.target})`
    const meta = [
      `${v.visits} visits`,
      v.guestVisits > 0 ? `${v.guestVisits} guest` : null,
      v.seat ? `seat=${v.seat}` : null,
      v.lastReferrer ? `from ${v.lastReferrer}` : null,
      ago(v.lastVisitedAt, now),
    ]
      .filter(Boolean)
      .join(" · ")
    console.log(`  [VISIT] ${v.day} ${v.kind} ${label} · ${meta}`)
  }

  console.log("")
  // 4. Demo games (site)
  const d24 = report.demoGames.last24h
  const dWin = report.demoGames.inWindow
  const selfNote = report.demoGames.selfInWindow > 0 ? ` · +${report.demoGames.selfInWindow} self` : ""
  console.log(
    `Demo Games (site): ${d24.count} new in last 24h (${d24.players} players, ${d24.completed} completed) · ${dWin.count} in ${label} (${dWin.players} players, ${dWin.completed} completed${selfNote})`
  )

  console.log("")
  // 5. New & active user activity
  console.log(
    `User Activity: ${report.userActivity.new24h} new in last 24h · ${report.userActivity.newInWindow} new / ${report.userActivity.activeInWindow} active in ${label}`
  )
  for (const u of report.userActivity.users.slice(0, 15)) {
    const tag = u.isNew24h ? "NEW 24h" : u.isNewInWindow ? "NEW" : "RETURNING"
    console.log(`  [${tag}] ${u.userId} (${ago(u.lastActiveAt, now)}): ${u.summary}`)
  }
  if (report.userActivity.users.length > 15) {
    console.log(`  ... and ${report.userActivity.users.length - 15} more active users`)
  }

  console.log("")
  // 6. AI Budget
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
