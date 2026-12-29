import { DEV_VERSION_SUFFIX } from "@d20/gm-core/telemetry/dev-version"

export type PlaytestSessionRow = {
  sessionId: string
  installationId: string
  saveId: string
  isSynthetic: boolean
  launchKind: "start" | "resume"
  mode: "solo" | "hosted"
  adventureId: string
  settingId: string
  difficulty?: string
  status: "active" | "completed" | "interrupted"
  endReason?: string
  appVersion: string
  os: string
  osVersion?: string
  arch: string
  gpuRenderer?: string
  provider: string
  model?: string
  effort?: string
  playbackSpeed?: string
  graphicsTier?: string
  stageMotion?: boolean
  party: Array<{
    premadeId?: string
    isPremade: boolean
    className?: string
    species?: string
    level: number
    aiControlled: boolean
  }>
  startedAt: number
  lastEventAt: number
  endedAt?: number
  durationMs: number
  activeDurationMs?: number
  rounds: number
  actionsCount: number
  suggestedActions: number
  editedSuggestions: number
  customActions: number
  hotspotActions: number
  checksCount: number
  checksPassed: number
  combatEncounters: number
  encounters: Array<{
    encounterId: string
    encounterTitle?: string
    enteredAt: number
    exitedAt?: number
    durationMs: number
    rounds: number
    hadCombat: boolean
    errorCount: number
  }>
  gmCalls: number
  gmFailures: number
  gmRetries: number
  gmSchemaRetries: number
  gmTimeouts: number
  gmTotalLatencyMs: number
  gmLatencySample: number[]
  /** How the scenes ran on the player's computer. Absent before the app sent it. */
  scenes?: {
    loads: number
    waitSample: number[]
    longestLoadFreezeMs: number
    seconds: number
    frames: number
    freezes: number
    longestFreezeMs: number
  }
  errorCount: number
  fatalErrorCount: number
  errorCategories: string[]
  hasStats: boolean
  hasTranscript: boolean
  transcriptBytes?: number
  transcriptRounds?: number
  linkedFeedbackIds: string[]
}

export type PlaytestErrorRow = {
  eventId: string
  sessionId: string
  installationId: string
  isSynthetic: boolean
  ts: number
  category: string
  code: string
  severity: string
  fingerprint: string
  message: string
  source: string
  adventureId?: string
  encounterId?: string
  turnOrder?: number
  assetPath?: string
  appVersion: string
  os: string
  arch: string
  provider?: string
  model?: string
  graphicsTier?: string
  recoverable: boolean
  stack?: string
  contextJson?: string
}

export type PlaytestFilters = {
  days?: "7" | "30" | "90" | "all"
  adventure?: string
  appVersion?: string
  platform?: string // "os" or "os/arch"
  provider?: string
  model?: string
  fingerprint?: string
  onlyErrors?: boolean
  onlyTranscripts?: boolean
  /** Sessions from the app in development, which are left out unless asked for or picked by version. */
  devBuilds?: boolean
}

export type PlaytestDashboardMetrics = {
  facets: {
    adventures: string[]
    appVersions: string[]
    platforms: string[]
    providers: string[]
    models: string[]
  }
  kpis: {
    uniqueInstallations: number
    returningInstallations: number
    totalSessions: number
    statsSessions: number
    startedSessions: number
    resumedSessions: number
    completedSessions: number
    interruptedSessions: number
    activeSessions: number
    completionRate: number | null
    avgDurationMs: number | null
    medianDurationMs: number | null
    avgRounds: number | null
    sessionsWithErrors: number
    errorSessionRate: number | null
    transcriptSessions: number
    transcriptShareRate: number | null
    totalGmCalls: number
    medianGmLatencyMs: number | null
    p95GmLatencyMs: number | null
    gmFailureRate: number | null
    gmRetryRate: number | null
    gmTimeouts: number
  }
  dailySeries: Array<{
    day: string
    sessions: number
    installations: number
    errors: number
  }>
  byAdventure: Array<{
    adventureId: string
    sessions: number
    starts: number
    resumes: number
    completed: number
    interrupted: number
    completionRate: number | null
    medianDurationMs: number | null
    errorRate: number
  }>
  funnelAdventureId: string | null
  encounterFunnel: Array<{
    encounterId: string
    encounterTitle?: string
    sessionsReached: number
    reachPct: number
    dropOffPct: number | null
    avgDurationMs: number
    medianDurationMs: number
    combatSessions: number
    errorCount: number
  }>
  byProviderModel: Array<{
    provider: string
    model: string
    sessions: number
    calls: number
    medianMs: number | null
    p95Ms: number | null
    failureRate: number | null
    retryRate: number | null
    schemaRetryRate: number | null
    timeouts: number
  }>
  byPlatformVersion: Array<{
    platform: string
    os: string
    arch: string
    appVersion: string
    sessions: number
    sessionsWithErrors: number
    errorRate: number
    totalErrors: number
    topCategory: string | null
  }>
  byComputer: Array<{
    computer: string
    platform: string
    sessions: number
    medianWaitMs: number | null
    fps: number | null
    freezesPerHour: number | null
    longestFreezeMs: number
  }>
  topFailures: Array<{
    fingerprint: string
    category: string
    code: string
    severity: string
    count: number
    uniqueInstallations: number
    affectedSessions: number
    appVersions: string[]
    adventures: string[]
    sampleMessage: string
    sampleAssetPath?: string
    lastSeenAt: number
    latestSessionId: string
  }>
  inputSources: {
    suggested: number
    editedSuggestions: number
    custom: number
    hotspot: number
    total: number
  }
  settingsDist: {
    graphicsTiers: Array<{ label: string; count: number }>
    playbackSpeeds: Array<{ label: string; count: number }>
  }
  sessions: PlaytestSessionRow[]
}

export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[idx] ?? null
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]!
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2)
}

export function formatPlatform(os: string, arch?: string): string {
  const osLabel = os === "darwin" ? "macOS" : os === "win32" ? "Windows" : os === "linux" ? "Linux" : os
  return arch && arch !== "unknown" ? `${osLabel} (${arch})` : osLabel
}

export function platformKey(os: string, arch: string): string {
  return `${os}/${arch}`
}

function dayKey(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10)
}

export function isDiagnosticOnlySession(session: Pick<PlaytestSessionRow, "sessionId">): boolean {
  return session.sessionId.startsWith("diag_")
}

export function computePlaytestMetrics(
  allSessions: readonly PlaytestSessionRow[],
  allErrors: readonly PlaytestErrorRow[],
  filters: PlaytestFilters = {}
): PlaytestDashboardMetrics {
  const allGameplaySessions = allSessions.filter((s) => !isDiagnosticOnlySession(s))
  const facets = {
    adventures: [...new Set(allGameplaySessions.map((s) => s.adventureId).filter((v) => v && v !== "unknown"))].sort(),
    appVersions: [...new Set(allSessions.map((s) => s.appVersion).filter(Boolean))].sort().reverse(),
    platforms: [...new Set(allSessions.map((s) => platformKey(s.os, s.arch)).filter(Boolean))].sort(),
    providers: [...new Set(allGameplaySessions.map((s) => s.provider).filter((v) => v && v !== "unknown"))].sort(),
    models: [...new Set(allGameplaySessions.map((s) => s.model || "default").filter(Boolean))].sort(),
  }

  const sessionsMatchingFingerprint = filters.fingerprint
    ? new Set(allErrors.filter((e) => e.fingerprint === filters.fingerprint).map((e) => e.sessionId))
    : null

  const matchedSessions = allSessions.filter((s) => {
    if (filters.adventure && s.adventureId !== filters.adventure) return false
    if (filters.appVersion && s.appVersion !== filters.appVersion) return false
    if (!filters.appVersion && !filters.devBuilds && s.appVersion.endsWith(DEV_VERSION_SUFFIX)) return false
    if (filters.platform && platformKey(s.os, s.arch) !== filters.platform && s.os !== filters.platform) return false
    if (filters.provider && s.provider !== filters.provider) return false
    if (filters.model && (s.model || "default") !== filters.model) return false
    if (filters.onlyErrors && s.errorCount === 0) return false
    if (filters.onlyTranscripts && !s.hasTranscript) return false
    if (sessionsMatchingFingerprint && !sessionsMatchingFingerprint.has(s.sessionId)) return false
    return true
  })

  // Pre-session / app-shell diagnostic captures (`diag_*`) feed error rollups and can be inspected when filtering
  // by errors or fingerprint, without distorting gameplay session counts, completion funnels, or GM stats.
  const sessions = matchedSessions.filter((s) => !isDiagnosticOnlySession(s))
  const listedSessions = filters.onlyErrors || filters.fingerprint ? matchedSessions : sessions

  const allowedSessionIds = new Set(matchedSessions.map((s) => s.sessionId))
  const errors = allErrors.filter((e) => allowedSessionIds.has(e.sessionId))

  // KPIs
  const installSessions = new Map<string, number>()
  const installResumed = new Set<string>()
  const durations: number[] = []
  const roundsList: number[] = []
  const allLatencies: number[] = []

  let statsSessions = 0
  let startedSessions = 0
  let resumedSessions = 0
  let completedSessions = 0
  let interruptedSessions = 0
  let activeSessions = 0
  let sessionsWithErrors = 0
  let transcriptSessions = 0
  let totalGmCalls = 0
  let totalGmFailures = 0
  let totalGmRetries = 0
  let gmTimeouts = 0

  for (const s of sessions) {
    installSessions.set(s.installationId, (installSessions.get(s.installationId) ?? 0) + 1)
    if (s.launchKind === "resume") {
      resumedSessions++
      installResumed.add(s.installationId)
    } else {
      startedSessions++
    }
    if (s.hasStats) statsSessions++
    if (s.status === "completed") completedSessions++
    else if (s.status === "interrupted") interruptedSessions++
    else activeSessions++

    if (s.errorCount > 0) sessionsWithErrors++
    if (s.hasTranscript) transcriptSessions++
    if (s.durationMs > 0) durations.push(s.durationMs)
    if (s.rounds > 0) roundsList.push(s.rounds)

    totalGmCalls += s.gmCalls
    totalGmFailures += s.gmFailures
    totalGmRetries += s.gmRetries
    gmTimeouts += s.gmTimeouts
    for (const ms of s.gmLatencySample) allLatencies.push(ms)
  }

  let returningInstallations = 0
  for (const [instId, count] of installSessions.entries()) {
    if (count > 1 || installResumed.has(instId)) returningInstallations++
  }

  const finishedCount = completedSessions + interruptedSessions
  const avgDurationMs = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null
  const avgRounds = roundsList.length ? Math.round((roundsList.reduce((a, b) => a + b, 0) / roundsList.length) * 10) / 10 : null

  // Daily time series
  const dailyMap = new Map<string, { sessions: number; installs: Set<string>; errors: number }>()
  for (const s of sessions) {
    const day = dayKey(s.startedAt)
    const entry = dailyMap.get(day) ?? { sessions: 0, installs: new Set<string>(), errors: 0 }
    entry.sessions++
    entry.installs.add(s.installationId)
    dailyMap.set(day, entry)
  }
  for (const e of errors) {
    const day = dayKey(e.ts)
    const entry = dailyMap.get(day) ?? { sessions: 0, installs: new Set<string>(), errors: 0 }
    entry.errors++
    dailyMap.set(day, entry)
  }
  const dailySeries = [...dailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-30)
    .map(([day, row]) => ({
      day,
      sessions: row.sessions,
      installations: row.installs.size,
      errors: row.errors,
    }))

  // Adventure starts & completion rates
  const advMap = new Map<
    string,
    { starts: number; resumes: number; completed: number; interrupted: number; sessions: number; durations: number[]; withErrors: number }
  >()
  for (const s of sessions) {
    const row = advMap.get(s.adventureId) ?? { starts: 0, resumes: 0, completed: 0, interrupted: 0, sessions: 0, durations: [], withErrors: 0 }
    row.sessions++
    if (s.launchKind === "resume") row.resumes++
    else row.starts++
    if (s.status === "completed") row.completed++
    if (s.status === "interrupted") row.interrupted++
    if (s.durationMs > 0) row.durations.push(s.durationMs)
    if (s.errorCount > 0) row.withErrors++
    advMap.set(s.adventureId, row)
  }
  const byAdventure = [...advMap.entries()]
    .map(([adventureId, row]) => {
      const done = row.completed + row.interrupted
      return {
        adventureId,
        sessions: row.sessions,
        starts: row.starts,
        resumes: row.resumes,
        completed: row.completed,
        interrupted: row.interrupted,
        completionRate: done > 0 ? Math.round((row.completed / done) * 100) : null,
        medianDurationMs: median(row.durations),
        errorRate: row.sessions > 0 ? Math.round((row.withErrors / row.sessions) * 100) : 0,
      }
    })
    .sort((a, b) => b.sessions - a.sessions)

  // Encounter progression & drop-off for selected adventure (or most-played adventure)
  const funnelAdventureId = filters.adventure || byAdventure[0]?.adventureId || null
  const funnelSessions = funnelAdventureId ? sessions.filter((s) => s.adventureId === funnelAdventureId && s.encounters.length > 0) : []
  const encStats = new Map<
    string,
    {
      encounterTitle?: string
      orderPositions: number[]
      sessionIds: Set<string>
      durations: number[]
      combatSessions: Set<string>
      errorCount: number
    }
  >()

  for (const s of funnelSessions) {
    const seenInSession = new Set<string>()
    s.encounters.forEach((enc, idx) => {
      const row = encStats.get(enc.encounterId) ?? {
        encounterTitle: enc.encounterTitle,
        orderPositions: [],
        sessionIds: new Set<string>(),
        durations: [],
        combatSessions: new Set<string>(),
        errorCount: 0,
      }
      if (enc.encounterTitle && !row.encounterTitle) row.encounterTitle = enc.encounterTitle
      if (!seenInSession.has(enc.encounterId)) {
        seenInSession.add(enc.encounterId)
        row.orderPositions.push(idx)
        row.sessionIds.add(s.sessionId)
      }
      if (enc.durationMs > 0) row.durations.push(enc.durationMs)
      if (enc.hadCombat) row.combatSessions.add(s.sessionId)
      row.errorCount += enc.errorCount
      encStats.set(enc.encounterId, row)
    })
  }

  const orderedEncounters = [...encStats.entries()]
    .map(([encounterId, row]) => ({
      encounterId,
      row,
      avgOrder: row.orderPositions.reduce((a, b) => a + b, 0) / Math.max(1, row.orderPositions.length),
    }))
    .sort((a, b) => a.avgOrder - b.avgOrder || b.row.sessionIds.size - a.row.sessionIds.size)

  const totalFunnelSessions = funnelSessions.length || 1
  const encounterFunnel = orderedEncounters.map(({ encounterId, row }, idx) => {
    const reached = row.sessionIds.size
    const prevReached = idx > 0 ? orderedEncounters[idx - 1]!.row.sessionIds.size : null
    const dropOffPct = prevReached && prevReached > 0 ? Math.max(0, Math.round(((prevReached - reached) / prevReached) * 100)) : null
    const avgDur = row.durations.length ? Math.round(row.durations.reduce((a, b) => a + b, 0) / row.durations.length) : 0
    return {
      encounterId,
      encounterTitle: row.encounterTitle,
      sessionsReached: reached,
      reachPct: Math.round((reached / totalFunnelSessions) * 100),
      dropOffPct,
      avgDurationMs: avgDur,
      medianDurationMs: median(row.durations) ?? 0,
      combatSessions: row.combatSessions.size,
      errorCount: row.errorCount,
    }
  })

  // GM response times by provider & model
  const gmMap = new Map<
    string,
    {
      provider: string
      model: string
      sessions: number
      calls: number
      failures: number
      retries: number
      schemaRetries: number
      timeouts: number
      latencies: number[]
    }
  >()
  for (const s of sessions) {
    const model = s.model || "default"
    const key = `${s.provider}::${model}`
    const row = gmMap.get(key) ?? {
      provider: s.provider,
      model,
      sessions: 0,
      calls: 0,
      failures: 0,
      retries: 0,
      schemaRetries: 0,
      timeouts: 0,
      latencies: [],
    }
    row.sessions++
    row.calls += s.gmCalls
    row.failures += s.gmFailures
    row.retries += s.gmRetries
    row.schemaRetries += s.gmSchemaRetries
    row.timeouts += s.gmTimeouts
    for (const ms of s.gmLatencySample) row.latencies.push(ms)
    gmMap.set(key, row)
  }
  const byProviderModel = [...gmMap.values()]
    .map((row) => ({
      provider: row.provider,
      model: row.model,
      sessions: row.sessions,
      calls: row.calls,
      medianMs: median(row.latencies),
      p95Ms: percentile(row.latencies, 95),
      failureRate: row.calls > 0 ? Math.round((row.failures / row.calls) * 1000) / 10 : null,
      retryRate: row.calls > 0 ? Math.round((row.retries / row.calls) * 1000) / 10 : null,
      schemaRetryRate: row.calls > 0 ? Math.round((row.schemaRetries / row.calls) * 1000) / 10 : null,
      timeouts: row.timeouts,
    }))
    .sort((a, b) => b.calls - a.calls || b.sessions - a.sessions)

  // Error rates by platform and app version
  const platMap = new Map<
    string,
    {
      os: string
      arch: string
      appVersion: string
      sessions: number
      sessionsWithErrors: number
      totalErrors: number
      categoryCounts: Map<string, number>
    }
  >()
  for (const s of sessions) {
    const key = `${s.os}::${s.arch}::${s.appVersion}`
    const row = platMap.get(key) ?? {
      os: s.os,
      arch: s.arch,
      appVersion: s.appVersion,
      sessions: 0,
      sessionsWithErrors: 0,
      totalErrors: 0,
      categoryCounts: new Map<string, number>(),
    }
    row.sessions++
    if (s.errorCount > 0) row.sessionsWithErrors++
    row.totalErrors += s.errorCount
    platMap.set(key, row)
  }
  for (const e of errors) {
    const key = `${e.os}::${e.arch}::${e.appVersion}`
    let row = platMap.get(key)
    if (!row) {
      row = {
        os: e.os,
        arch: e.arch,
        appVersion: e.appVersion,
        sessions: 0,
        sessionsWithErrors: 0,
        totalErrors: 0,
        categoryCounts: new Map<string, number>(),
      }
      platMap.set(key, row)
    }
    if (e.sessionId.startsWith("diag_")) {
      row.totalErrors++
    }
    row.categoryCounts.set(e.category, (row.categoryCounts.get(e.category) ?? 0) + 1)
  }
  const byPlatformVersion = [...platMap.values()]
    .map((row) => {
      const topCat = [...row.categoryCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
      return {
        platform: formatPlatform(row.os, row.arch),
        os: row.os,
        arch: row.arch,
        appVersion: row.appVersion,
        sessions: row.sessions,
        sessionsWithErrors: row.sessionsWithErrors,
        errorRate: row.sessions > 0 ? Math.round((row.sessionsWithErrors / row.sessions) * 100) : 0,
        totalErrors: row.totalErrors,
        topCategory: topCat,
      }
    })
    .sort((a, b) => b.errorRate - a.errorRate || b.totalErrors - a.totalErrors || b.sessions - a.sessions)

  // How scenes load and run, by the graphics chip they ran on
  const computerMap = new Map<string, { computer: string; platform: string; sessions: number; waits: number[]; seconds: number; frames: number; freezes: number; longest: number }>()
  for (const s of sessions) {
    if (!s.scenes) continue
    const platform = formatPlatform(s.os, s.arch)
    const computer = s.gpuRenderer ?? "Unknown graphics"
    const row = computerMap.get(`${computer}::${platform}`) ?? { computer, platform, sessions: 0, waits: [], seconds: 0, frames: 0, freezes: 0, longest: 0 }
    row.sessions++
    row.waits.push(...s.scenes.waitSample)
    row.seconds += s.scenes.seconds
    row.frames += s.scenes.frames
    row.freezes += s.scenes.freezes
    row.longest = Math.max(row.longest, s.scenes.longestFreezeMs, s.scenes.longestLoadFreezeMs)
    computerMap.set(`${computer}::${platform}`, row)
  }
  const byComputer = [...computerMap.values()]
    .map((row) => ({
      computer: row.computer,
      platform: row.platform,
      sessions: row.sessions,
      medianWaitMs: median(row.waits),
      fps: row.seconds > 0 ? Math.round(row.frames / row.seconds) : null,
      freezesPerHour: row.seconds > 0 ? Math.round((row.freezes * 36_000) / row.seconds) / 10 : null,
      longestFreezeMs: row.longest,
    }))
    .sort((a, b) => b.sessions - a.sessions || a.computer.localeCompare(b.computer))

  // Most common technical failures grouped by fingerprint
  const failMap = new Map<
    string,
    {
      fingerprint: string
      category: string
      code: string
      severity: string
      count: number
      installations: Set<string>
      sessions: Set<string>
      appVersions: Set<string>
      adventures: Set<string>
      sampleMessage: string
      sampleAssetPath?: string
      lastSeenAt: number
      latestSessionId: string
    }
  >()
  for (const e of errors) {
    const existing = failMap.get(e.fingerprint)
    if (!existing) {
      failMap.set(e.fingerprint, {
        fingerprint: e.fingerprint,
        category: e.category,
        code: e.code,
        severity: e.severity,
        count: 1,
        installations: new Set([e.installationId]),
        sessions: new Set([e.sessionId]),
        appVersions: new Set([e.appVersion]),
        adventures: new Set(e.adventureId ? [e.adventureId] : []),
        sampleMessage: e.message,
        sampleAssetPath: e.assetPath,
        lastSeenAt: e.ts,
        latestSessionId: e.sessionId,
      })
    } else {
      existing.count++
      existing.installations.add(e.installationId)
      existing.sessions.add(e.sessionId)
      existing.appVersions.add(e.appVersion)
      if (e.adventureId) existing.adventures.add(e.adventureId)
      if (e.ts > existing.lastSeenAt) {
        existing.lastSeenAt = e.ts
        existing.latestSessionId = e.sessionId
        existing.sampleMessage = e.message
        if (e.assetPath) existing.sampleAssetPath = e.assetPath
      }
    }
  }
  const topFailures = [...failMap.values()]
    .map((f) => ({
      fingerprint: f.fingerprint,
      category: f.category,
      code: f.code,
      severity: f.severity,
      count: f.count,
      uniqueInstallations: f.installations.size,
      affectedSessions: f.sessions.size,
      appVersions: [...f.appVersions].sort().reverse(),
      adventures: [...f.adventures].sort(),
      sampleMessage: f.sampleMessage,
      sampleAssetPath: f.sampleAssetPath,
      lastSeenAt: f.lastSeenAt,
      latestSessionId: f.latestSessionId,
    }))
    .sort((a, b) => b.count - a.count || b.uniqueInstallations - a.uniqueInstallations || b.lastSeenAt - a.lastSeenAt)

  // Input source & settings distributions
  const inputSources = { suggested: 0, editedSuggestions: 0, custom: 0, hotspot: 0, total: 0 }
  const tierMap = new Map<string, number>()
  const speedMap = new Map<string, number>()
  for (const s of sessions) {
    inputSources.suggested += s.suggestedActions
    inputSources.editedSuggestions += s.editedSuggestions
    inputSources.custom += s.customActions
    inputSources.hotspot += s.hotspotActions
    if (s.graphicsTier) tierMap.set(s.graphicsTier, (tierMap.get(s.graphicsTier) ?? 0) + 1)
    if (s.playbackSpeed) speedMap.set(s.playbackSpeed, (speedMap.get(s.playbackSpeed) ?? 0) + 1)
  }
  inputSources.total = inputSources.suggested + inputSources.editedSuggestions + inputSources.custom + inputSources.hotspot

  return {
    facets,
    kpis: {
      uniqueInstallations: installSessions.size,
      returningInstallations,
      totalSessions: sessions.length,
      statsSessions,
      startedSessions,
      resumedSessions,
      completedSessions,
      interruptedSessions,
      activeSessions,
      completionRate: finishedCount > 0 ? Math.round((completedSessions / finishedCount) * 100) : null,
      avgDurationMs,
      medianDurationMs: median(durations),
      avgRounds,
      sessionsWithErrors,
      errorSessionRate: sessions.length > 0 ? Math.round((sessionsWithErrors / sessions.length) * 100) : null,
      transcriptSessions,
      transcriptShareRate: sessions.length > 0 ? Math.round((transcriptSessions / sessions.length) * 100) : null,
      totalGmCalls,
      medianGmLatencyMs: median(allLatencies),
      p95GmLatencyMs: percentile(allLatencies, 95),
      gmFailureRate: totalGmCalls > 0 ? Math.round((totalGmFailures / totalGmCalls) * 1000) / 10 : null,
      gmRetryRate: totalGmCalls > 0 ? Math.round((totalGmRetries / totalGmCalls) * 1000) / 10 : null,
      gmTimeouts,
    },
    dailySeries,
    byAdventure,
    funnelAdventureId,
    encounterFunnel,
    byProviderModel,
    byPlatformVersion,
    byComputer,
    topFailures,
    inputSources,
    settingsDist: {
      graphicsTiers: [...tierMap.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
      playbackSpeeds: [...speedMap.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    },
    sessions: listedSessions,
  }
}
