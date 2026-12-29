import type { Metadata } from "next"
import Link from "next/link"
import { AdminConfigMessage } from "@/components/admin/admin-config-message"
import { PlaytestingAdminActions, PlaytestingFilterBar } from "@/components/admin/playtesting-controls"
import { LedgerHead } from "@/components/layout/ledger-page"
import { api } from "@/convex/_generated/api"
import { formatDuration, formatSlugTitle } from "@/lib/admin/adventure-summary"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { isPlaytestingIngestEnabled } from "@/lib/playtesting/auth"
import {
  computePlaytestMetrics,
  formatPlatform,
  type PlaytestErrorRow,
  type PlaytestFilters,
  type PlaytestSessionRow,
} from "@/lib/playtesting/metrics"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Playtesting · Admin" }

const DAY_MS = 24 * 60 * 60 * 1000

const formatMs = (ms: number | null) => {
  if (ms === null) return "—"
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

const ago = (ms: number) => {
  const minutes = Math.round((Date.now() - ms) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

const statusTone = {
  active: "is-accent",
  completed: "is-good",
  interrupted: "is-warn",
} as const

const statusLabel = {
  active: "Active",
  completed: "Completed",
  interrupted: "Interrupted",
} as const

const severityTone = {
  fatal: "is-bad",
  error: "is-bad",
  warning: "is-warn",
} as const

function param(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0]?.trim() || undefined
  return value?.trim() || undefined
}

export default async function AdminPlaytestingPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { isAdmin, requiresSetup } = await requireAdmin()
  if (requiresSetup) {
    return (
      <div className="max-w-2xl py-12">
        <AdminConfigMessage />
      </div>
    )
  }
  if (!isAdmin) return <LedgerHead title="Access Denied" />

  const sp = await props.searchParams
  const dataset: "real" | "synthetic" = param(sp.dataset) === "synthetic" ? "synthetic" : "real"
  const rawDays = param(sp.days)
  const days: PlaytestFilters["days"] = rawDays === "7" || rawDays === "90" || rawDays === "all" ? rawDays : "30"
  const sinceMs = days === "all" ? 0 : Date.now() - Number(days) * DAY_MS

  const filters: PlaytestFilters = {
    days,
    adventure: param(sp.adventure),
    appVersion: param(sp.appVersion),
    platform: param(sp.platform),
    provider: param(sp.provider),
    model: param(sp.model),
    fingerprint: param(sp.fingerprint),
    onlyErrors: param(sp.onlyErrors) === "1",
    onlyTranscripts: param(sp.onlyTranscripts) === "1",
    devBuilds: param(sp.devBuilds) === "1",
  }

  const data = await convex
    .query(api.playtesting.adminDashboardData, {
      isSynthetic: dataset === "synthetic",
      sinceMs,
      limit: 500,
    })
    .catch(() => null)

  const metrics = data
    ? computePlaytestMetrics(data.sessions as PlaytestSessionRow[], data.errors as PlaytestErrorRow[], filters)
    : null
  const ingestEnabled = isPlaytestingIngestEnabled()

  const buildFilterHref = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams()
    if (dataset === "synthetic") p.set("dataset", "synthetic")
    if (days !== "30") p.set("days", days)
    if (filters.adventure) p.set("adventure", filters.adventure)
    if (filters.appVersion) p.set("appVersion", filters.appVersion)
    if (filters.platform) p.set("platform", filters.platform)
    if (filters.provider) p.set("provider", filters.provider)
    if (filters.model) p.set("model", filters.model)
    if (filters.devBuilds) p.set("devBuilds", "1")
    for (const [k, v] of Object.entries(extra)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    const qs = p.toString()
    return qs ? `/admin/playtesting?${qs}` : "/admin/playtesting"
  }

  const maxDailySessions = Math.max(1, ...(metrics?.dailySeries.map((d) => d.sessions) ?? [1]))

  return (
    <>
      <LedgerHead
        title="Playtesting"
        subtitle={
          <>
            <span>Opt-in desktop playtesting &amp; technical diagnostics</span>
            {dataset === "synthetic" ? (
              <span className="up-pill is-warn">Synthetic Test Data</span>
            ) : (
              <span className="up-pill is-accent">Real Opt-In Sample</span>
            )}
            <span className={`up-pill ${ingestEnabled ? "is-good" : ""}`}>
              {ingestEnabled ? "Ingestion Active" : "Production Collection Paused"}
            </span>
          </>
        }
        actions={<PlaytestingAdminActions hasSyntheticData={Boolean(data?.hasSyntheticData)} />}
      />

      <div className="up-well mb-4 flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
        <p className="m-0 font-sans" style={{ color: "var(--up-muted)" }}>
          <strong style={{ color: "var(--up-strong)" }}>Opt-in sample notice:</strong> These counts cover only participating desktop installations that explicitly enabled sharing — not total player counts. Solo transcripts are shared under a separate consent and are never automatically sent to external AI providers.
        </p>
        {dataset === "real" && !data?.hasRealData && data?.hasSyntheticData && (
          <Link href="/admin/playtesting?dataset=synthetic" className="up-link shrink-0 font-medium">
            View synthetic test data →
          </Link>
        )}
      </div>

      {metrics && (
        <PlaytestingFilterBar dataset={dataset} filters={filters} facets={metrics.facets} />
      )}

      {!metrics ? (
        <section className="up-panel">
          <p className="up-empty">Could not load playtesting data from Convex.</p>
        </section>
      ) : (
        <>
          <div className="up-stats">
            <div className="up-stat">
              <p className="up-label">Opt-In Installations</p>
              <p className="up-stat-value">{metrics.kpis.uniqueInstallations}</p>
              <p className="up-stat-sub">
                {metrics.kpis.returningInstallations} returning · sample only
              </p>
            </div>
            <div className="up-stat">
              <p className="up-label">Sessions</p>
              <p className="up-stat-value">{metrics.kpis.totalSessions}</p>
              <p className="up-stat-sub">
                {metrics.kpis.startedSessions} fresh · {metrics.kpis.resumedSessions} resumed ·{" "}
                {metrics.kpis.completionRate !== null ? `${metrics.kpis.completionRate}% completed` : "—"}
              </p>
            </div>
            <div className="up-stat">
              <p className="up-label">Session Duration</p>
              <p className="up-stat-value">{formatDuration(metrics.kpis.medianDurationMs)}</p>
              <p className="up-stat-sub">
                median · avg {formatDuration(metrics.kpis.avgDurationMs)} · {metrics.kpis.avgRounds ?? "—"} avg rounds
              </p>
            </div>
            <div className="up-stat">
              <p className="up-label">Errors &amp; GM Speed</p>
              <p className="up-stat-value">
                {metrics.kpis.errorSessionRate !== null ? `${metrics.kpis.errorSessionRate}%` : "—"}
              </p>
              <p className="up-stat-sub">
                sessions w/ errors · GM median {formatMs(metrics.kpis.medianGmLatencyMs)}
                {metrics.kpis.gmTimeouts > 0 ? ` · ${metrics.kpis.gmTimeouts} timeouts` : ""}
              </p>
            </div>
          </div>

          {metrics.sessions.length === 0 ? (
            <section className="up-panel">
              <div className="up-panel-body space-y-2 py-10 text-center">
                <p className="up-prose !m-0">
                  {dataset === "real"
                    ? "No real opt-in playtesting sessions match these filters yet."
                    : "No synthetic test sessions are loaded yet."}
                </p>
                <p className="up-small">
                  {dataset === "real"
                    ? "Use Seed Synthetic Data above to preview and verify the dashboard with isolated test sessions."
                    : "Click Seed Synthetic Data above to generate realistic solo sessions, resumed saves, Covert Cargo WASM/KTX2 errors, and shared transcripts."}
                </p>
              </div>
            </section>
          ) : (
            <div className="grid gap-4">
              {/* Sessions & Active Opt-In Players Over Time */}
              {metrics.dailySeries.length > 0 && (
                <section className="up-panel">
                  <div className="up-panel-head">
                    <h2>Sessions &amp; Active Opt-In Players Over Time</h2>
                    <span className="up-small">
                      {metrics.kpis.transcriptSessions} shared{" "}
                      {metrics.kpis.transcriptSessions === 1 ? "transcript" : "transcripts"} (
                      {metrics.kpis.transcriptShareRate ?? 0}% of sessions)
                    </span>
                  </div>
                  <div className="up-panel-body">
                    <div className="flex h-36 items-end gap-1.5 overflow-x-auto pb-1">
                      {metrics.dailySeries.map((bucket) => {
                        const pct = Math.max(8, Math.round((bucket.sessions / maxDailySessions) * 100))
                        return (
                          <div
                            key={bucket.day}
                            className="flex min-w-[32px] flex-1 flex-col items-center gap-1"
                            title={`${bucket.day}: ${bucket.sessions} sessions, ${bucket.installations} opt-in installations, ${bucket.errors} errors`}
                          >
                            <span className="font-mono text-[10px]" style={{ color: "var(--up-muted)" }}>
                              {bucket.sessions}
                            </span>
                            <div className="relative flex h-24 w-full max-w-[28px] items-end rounded-sm" style={{ background: "var(--up-raise)" }}>
                              <div
                                className="w-full rounded-sm"
                                style={{
                                  height: `${pct}%`,
                                  background: bucket.errors > 0 ? "var(--up-warn)" : "var(--up-accent)",
                                }}
                              />
                            </div>
                            <span className="font-mono text-[10px]" style={{ color: "var(--up-faint)" }}>
                              {bucket.day.slice(5)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                    <div className="up-small mt-2 flex flex-wrap items-center gap-4 !text-xs">
                      <span>Blue bars: sessions without technical errors · Amber bars: days with technical errors</span>
                      <span>
                        Completed: {metrics.kpis.completedSessions} · Interrupted: {metrics.kpis.interruptedSessions} · Active: {metrics.kpis.activeSessions}
                      </span>
                    </div>
                  </div>
                </section>
              )}

              {/* Most Common Technical Failures */}
              <section className="up-panel">
                <div className="up-panel-head">
                  <h2>Most Common Technical Failures</h2>
                  <span className="up-small">
                    {metrics.topFailures.length} distinct {metrics.topFailures.length === 1 ? "signature" : "signatures"}
                  </span>
                </div>
                {metrics.topFailures.length === 0 ? (
                  <p className="up-empty">No technical errors recorded in this window.</p>
                ) : (
                  <div className="up-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Failure</th>
                          <th>Count</th>
                          <th>Installations</th>
                          <th>Versions / Adventures</th>
                          <th>Last Seen</th>
                          <th align="right">Investigate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {metrics.topFailures.slice(0, 12).map((failure) => (
                          <tr key={failure.fingerprint}>
                            <td>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`up-tag ${severityTone[failure.severity as keyof typeof severityTone] ?? ""}`}>
                                  {failure.category}
                                </span>
                                <code className="up-code">{failure.code}</code>
                              </div>
                              <p className="mt-1 line-clamp-2 max-w-md font-sans text-xs" style={{ color: "var(--up-text)" }}>
                                {failure.sampleMessage}
                              </p>
                              {failure.sampleAssetPath && (
                                <p className="up-small font-mono !text-[11px]">{failure.sampleAssetPath}</p>
                              )}
                            </td>
                            <td className="font-mono text-xs">{failure.count}</td>
                            <td className="whitespace-nowrap font-mono text-xs">
                              {failure.uniqueInstallations} inst · {failure.affectedSessions} sess
                            </td>
                            <td>
                              <div className="flex flex-wrap gap-1">
                                {failure.appVersions.slice(0, 3).map((v) => (
                                  <span key={v} className="up-tag">
                                    v{v}
                                  </span>
                                ))}
                                {failure.adventures.slice(0, 2).map((adv) => (
                                  <span key={adv} className="up-tag is-accent">
                                    {formatSlugTitle(adv)}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="whitespace-nowrap text-xs">{ago(failure.lastSeenAt)}</td>
                            <td align="right" className="whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                <Link
                                  className="up-btn is-xs"
                                  href={buildFilterHref({ fingerprint: failure.fingerprint })}
                                >
                                  Filter
                                </Link>
                                <Link
                                  className="up-btn is-xs"
                                  href={`/admin/playtesting/${encodeURIComponent(failure.latestSessionId)}`}
                                >
                                  Session
                                </Link>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Adventure Starts & Completion + Encounter Progression & Drop-off */}
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="up-panel">
                  <div className="up-panel-head">
                    <h2>Adventures &amp; Completion</h2>
                    <span className="up-small">Click an adventure to inspect its drop-off</span>
                  </div>
                  <div className="up-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Adventure</th>
                          <th>Starts / Resumes</th>
                          <th>Completion</th>
                          <th>Median</th>
                          <th align="right">Errors</th>
                        </tr>
                      </thead>
                      <tbody>
                        {metrics.byAdventure.map((row) => (
                          <tr key={row.adventureId}>
                            <td>
                              <Link className="up-link font-medium" href={buildFilterHref({ adventure: row.adventureId })}>
                                {formatSlugTitle(row.adventureId)}
                              </Link>
                            </td>
                            <td className="whitespace-nowrap font-mono text-xs">
                              {row.starts} / {row.resumes}
                            </td>
                            <td className="whitespace-nowrap">
                              {row.completionRate !== null ? (
                                <span className={`up-pill ${row.completionRate >= 60 ? "is-good" : "is-warn"}`}>
                                  {row.completionRate}% ({row.completed}/{row.completed + row.interrupted})
                                </span>
                              ) : (
                                <span className="up-small">Active only</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap font-mono text-xs">{formatDuration(row.medianDurationMs)}</td>
                            <td align="right" className="whitespace-nowrap font-mono text-xs">
                              {row.errorRate > 0 ? <span className="up-tag is-bad">{row.errorRate}%</span> : "0%"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="up-panel">
                  <div className="up-panel-head">
                    <h2>Encounter Progression &amp; Drop-Off</h2>
                    {metrics.funnelAdventureId && (
                      <span className="up-tag is-accent">{formatSlugTitle(metrics.funnelAdventureId)}</span>
                    )}
                  </div>
                  {metrics.encounterFunnel.length === 0 ? (
                    <p className="up-empty">No encounter transitions recorded for this selection.</p>
                  ) : (
                    <div className="up-table">
                      <table>
                        <thead>
                          <tr>
                            <th>Encounter</th>
                            <th>Reached</th>
                            <th>Drop-Off</th>
                            <th>Median Time</th>
                            <th align="right">Errors</th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.encounterFunnel.map((step) => (
                            <tr key={step.encounterId}>
                              <td>
                                <div className="font-medium">{step.encounterTitle || formatSlugTitle(step.encounterId)}</div>
                                <div className="up-meter mt-1 !h-1.5">
                                  <div style={{ width: `${step.reachPct}%` }} />
                                </div>
                              </td>
                              <td className="whitespace-nowrap font-mono text-xs">
                                {step.sessionsReached} ({step.reachPct}%)
                              </td>
                              <td className="whitespace-nowrap font-mono text-xs">
                                {step.dropOffPct !== null ? (
                                  <span className={step.dropOffPct >= 40 ? "up-tag is-warn" : ""}>-{step.dropOffPct}%</span>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="whitespace-nowrap font-mono text-xs">{formatDuration(step.medianDurationMs || step.avgDurationMs)}</td>
                              <td align="right" className="whitespace-nowrap font-mono text-xs">
                                {step.errorCount > 0 ? <span className="up-tag is-bad">{step.errorCount}</span> : "0"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>

              {metrics.byComputer.length > 0 && (
                <section className="up-panel">
                  <div className="up-panel-head">
                    <h2>Scene Speed by Computer</h2>
                    <span className="up-small">A freeze is a quarter second or more with no new frame</span>
                  </div>
                  <div className="up-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Graphics</th>
                          <th>Sessions</th>
                          <th>Median Wait</th>
                          <th>Frame Rate</th>
                          <th>Freezes an Hour</th>
                          <th align="right">Longest Freeze</th>
                        </tr>
                      </thead>
                      <tbody>
                        {metrics.byComputer.map((row) => (
                          <tr key={`${row.computer}:${row.platform}`}>
                            <td>
                              <div className="font-medium">{row.computer}</div>
                              <div className="up-small">{row.platform}</div>
                            </td>
                            <td className="font-mono text-xs">{row.sessions}</td>
                            <td className="whitespace-nowrap font-mono text-xs">{formatMs(row.medianWaitMs)}</td>
                            <td className="whitespace-nowrap font-mono text-xs">{row.fps !== null ? `${row.fps} fps` : "—"}</td>
                            <td className="font-mono text-xs">{row.freezesPerHour ?? "—"}</td>
                            <td align="right" className="whitespace-nowrap font-mono text-xs">
                              <span className={`up-tag ${row.longestFreezeMs >= 1000 ? "is-bad" : row.longestFreezeMs >= 250 ? "is-warn" : "is-good"}`}>{formatMs(row.longestFreezeMs)}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* GM Response Times by Provider/Model + Error Rates by Platform/Version */}
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="up-panel">
                  <div className="up-panel-head">
                    <h2>GM Response Times by Provider &amp; Model</h2>
                    <span className="up-small">{metrics.kpis.totalGmCalls} total calls</span>
                  </div>
                  <div className="up-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Provider / Model</th>
                          <th>Calls</th>
                          <th>Median / P95</th>
                          <th>Fail / Retry</th>
                          <th align="right">Timeouts</th>
                        </tr>
                      </thead>
                      <tbody>
                        {metrics.byProviderModel.map((row) => (
                          <tr key={`${row.provider}:${row.model}`}>
                            <td>
                              <div className="font-medium">{row.provider}</div>
                              <div className="up-small font-mono !text-xs">{row.model}</div>
                            </td>
                            <td className="font-mono text-xs">{row.calls}</td>
                            <td className="whitespace-nowrap font-mono text-xs">
                              {formatMs(row.medianMs)} / {formatMs(row.p95Ms)}
                            </td>
                            <td className="whitespace-nowrap font-mono text-xs">
                              {row.failureRate !== null ? `${row.failureRate}%` : "—"} /{" "}
                              {row.retryRate !== null ? `${row.retryRate}%` : "—"}
                            </td>
                            <td align="right" className="font-mono text-xs">
                              {row.timeouts > 0 ? <span className="up-tag is-bad">{row.timeouts}</span> : "0"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="up-panel">
                  <div className="up-panel-head">
                    <h2>Error Rates by Platform &amp; App Version</h2>
                  </div>
                  <div className="up-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Platform</th>
                          <th>Version</th>
                          <th>Sessions</th>
                          <th>Error Rate</th>
                          <th align="right">Top Category</th>
                        </tr>
                      </thead>
                      <tbody>
                        {metrics.byPlatformVersion.map((row) => (
                          <tr key={`${row.os}:${row.arch}:${row.appVersion}`}>
                            <td className="whitespace-nowrap">{row.platform}</td>
                            <td className="font-mono text-xs">v{row.appVersion}</td>
                            <td className="font-mono text-xs">
                              {row.sessionsWithErrors}/{row.sessions}
                            </td>
                            <td>
                              <span className={`up-tag ${row.errorRate >= 30 ? "is-bad" : row.errorRate > 0 ? "is-warn" : "is-good"}`}>
                                {row.errorRate}%
                              </span>
                            </td>
                            <td align="right">
                              {row.topCategory ? <code className="up-code">{row.topCategory}</code> : <span className="up-small">None</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              {/* Action Input Sources & Settings Breakdown */}
              <section className="up-panel">
                <div className="up-panel-head">
                  <h2>Player Input Sources &amp; Client Settings</h2>
                  <span className="up-small">{metrics.inputSources.total} categorized player actions</span>
                </div>
                <div className="up-panel-body grid gap-4 md:grid-cols-3">
                  <div>
                    <p className="up-label !mb-2">Suggested vs Custom Actions</p>
                    <dl className="space-y-1 font-sans text-xs">
                      <div className="flex justify-between">
                        <dt>Suggested (unmodified)</dt>
                        <dd className="font-mono">{metrics.inputSources.suggested}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Edited suggestion</dt>
                        <dd className="font-mono">{metrics.inputSources.editedSuggestions}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Custom-written</dt>
                        <dd className="font-mono">{metrics.inputSources.custom}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Stage hotspot / map click</dt>
                        <dd className="font-mono">{metrics.inputSources.hotspot}</dd>
                      </div>
                    </dl>
                  </div>
                  <div>
                    <p className="up-label !mb-2">Graphics Tier</p>
                    <div className="flex flex-wrap gap-1.5">
                      {metrics.settingsDist.graphicsTiers.length === 0 ? (
                        <span className="up-small">No tier data</span>
                      ) : (
                        metrics.settingsDist.graphicsTiers.map((t) => (
                          <span key={t.label} className="up-tag capitalize">
                            {t.label}: {t.count}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="up-label !mb-2">Playback Speed</p>
                    <div className="flex flex-wrap gap-1.5">
                      {metrics.settingsDist.playbackSpeeds.length === 0 ? (
                        <span className="up-small">No speed data</span>
                      ) : (
                        metrics.settingsDist.playbackSpeeds.map((s) => (
                          <span key={s.label} className="up-tag">
                            {s.label}: {s.count}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Recent Sessions */}
              <section className="up-panel">
                <div className="up-panel-head">
                  <h2>Sessions</h2>
                  <span className="up-small">
                    Showing {Math.min(50, metrics.sessions.length)} of {metrics.sessions.length}, newest first
                  </span>
                </div>
                <div className="up-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Adventure &amp; Session</th>
                        <th>Status</th>
                        <th>Platform</th>
                        <th>GM</th>
                        <th>Progress</th>
                        <th>Signals</th>
                        <th align="right">Started</th>
                      </tr>
                    </thead>
                    <tbody>
                      {metrics.sessions.slice(0, 50).map((session) => (
                        <tr key={session.sessionId}>
                          <td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link className="up-link font-medium" href={`/admin/playtesting/${encodeURIComponent(session.sessionId)}`}>
                                {formatSlugTitle(session.adventureId)}
                              </Link>
                              <span className="up-tag">{session.launchKind === "resume" ? "Resumed" : "Fresh"}</span>
                              {session.mode === "hosted" && <span className="up-tag">Hosted</span>}
                            </div>
                            <div className="up-small font-mono !text-[11px]">{session.sessionId}</div>
                          </td>
                          <td className="whitespace-nowrap">
                            <span className={`up-pill ${statusTone[session.status]}`}>{statusLabel[session.status]}</span>
                          </td>
                          <td className="whitespace-nowrap text-xs">
                            <div>{formatPlatform(session.os, session.arch)}</div>
                            <div className="up-small font-mono !text-[11px]">v{session.appVersion}</div>
                          </td>
                          <td className="text-xs">
                            <div>{session.provider}</div>
                            {session.model && <div className="up-small font-mono !text-[11px]">{session.model}</div>}
                          </td>
                          <td className="whitespace-nowrap font-mono text-xs">
                            <div>
                              {session.rounds}r · {formatDuration(session.durationMs)}
                            </div>
                            <div className="up-small !text-[11px]">{session.encounters.length} enc</div>
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {session.errorCount > 0 && (
                                <span className={`up-tag ${session.fatalErrorCount > 0 ? "is-bad" : "is-warn"}`}>
                                  {session.errorCount} {session.errorCount === 1 ? "err" : "errs"}
                                </span>
                              )}
                              {session.hasTranscript && <span className="up-tag is-accent">Transcript</span>}
                              {session.linkedFeedbackIds.length > 0 && <span className="up-tag is-good">Feedback</span>}
                            </div>
                          </td>
                          <td align="right" className="whitespace-nowrap text-xs">
                            {ago(session.startedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </>
  )
}
