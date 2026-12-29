import { ArrowLeft, Download } from "@d20/ui/pen-icons"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminConfigMessage } from "@/components/admin/admin-config-message"
import { DeletePlaytestSessionButton } from "@/components/admin/playtesting-controls"
import { LedgerHead } from "@/components/layout/ledger-page"
import { api } from "@/convex/_generated/api"
import { formatDuration, formatSlugTitle } from "@/lib/admin/adventure-summary"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { listFeedback } from "@/lib/feedback/store"
import { formatPlatform, median } from "@/lib/playtesting/metrics"
import { readPlaytestTranscript } from "@/lib/playtesting/s3"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Session Detail · Playtesting · Admin" }

const formatTimestamp = (ms: number) =>
  new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "America/Chicago",
  })

const formatTimeShort = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "America/Chicago",
  })

const formatMs = (ms: number | null) => {
  if (ms === null) return "—"
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

const statusTone = {
  active: "is-accent",
  completed: "is-good",
  interrupted: "is-warn",
} as const

export default async function AdminPlaytestSessionDetailPage(props: {
  params: Promise<{ sessionId: string }>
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

  const { sessionId } = await props.params
  const detail = await convex.query(api.playtesting.adminSessionDetail, { sessionId }).catch(() => null)
  if (!detail) return notFound()

  const { session, events, errors, installationSessions } = detail
  const [transcript, allFeedback] = await Promise.all([
    session.hasTranscript && session.transcriptKey ? readPlaytestTranscript(session.transcriptKey) : Promise.resolve(null),
    listFeedback(200).catch(() => []),
  ])

  const relatedFeedback = allFeedback.filter((note) => note.context.playtestingSessionId === session.sessionId)
  const errorByEventId = new Map(errors.map((e) => [e.eventId, e]))
  const medianGm = median(session.gmLatencySample)
  const backHref = session.isSynthetic ? "/admin/playtesting?dataset=synthetic" : "/admin/playtesting"

  const charNames = new Map(transcript?.characters.map((c) => [c.id, c.name]) ?? [])
  const nameOf = (id: string | undefined) => (id ? charNames.get(id) ?? formatSlugTitle(id) : "Unknown")

  return (
    <>
      <div className="mb-3">
        <Link href={backHref} className="up-back items-center">
          <ArrowLeft className="size-4" />
          Playtesting
        </Link>
      </div>

      <LedgerHead
        title={session.sessionId.startsWith("diag_") ? "Desktop Diagnostics" : formatSlugTitle(session.adventureId)}
        subtitle={
          <>
            {session.sessionId.startsWith("diag_") ? (
              <span className="up-pill is-warn">App Diagnostics</span>
            ) : (
              <>
                <span className={`up-pill ${statusTone[session.status]}`}>{formatSlugTitle(session.status)}</span>
                <span className="up-pill">{session.launchKind === "resume" ? "Resumed Save" : "Fresh Start"}</span>
              </>
            )}
            {session.isSynthetic && <span className="up-pill is-warn">Synthetic Test Session</span>}
            {session.mode === "hosted" && <span className="up-pill">Hosted</span>}
            {!session.hasStats && <span className="up-pill">Transcript-Only Consent</span>}
            <span>Started {formatTimestamp(session.startedAt)}</span>
            <span className="font-mono text-xs">{session.sessionId}</span>
          </>
        }
        actions={<DeletePlaytestSessionButton sessionId={session.sessionId} isSynthetic={session.isSynthetic} />}
      />

      <div className="up-stats">
        <div className="up-stat">
          <p className="up-label">Duration &amp; Rounds</p>
          <p className="up-stat-value">{formatDuration(session.durationMs)}</p>
          <p className="up-stat-sub">
            {session.rounds} rounds · {session.encounters.length} encounters
            {session.endReason ? ` · ${session.endReason.replace(/_/g, " ")}` : ""}
          </p>
        </div>
        <div className="up-stat">
          <p className="up-label">Actions &amp; Checks</p>
          <p className="up-stat-value">{session.actionsCount}</p>
          <p className="up-stat-sub">
            {session.suggestedActions} suggested · {session.customActions} custom · {session.checksPassed}/{session.checksCount} checks passed
          </p>
        </div>
        <div className="up-stat">
          <p className="up-label">GM Performance</p>
          <p className="up-stat-value">{formatMs(medianGm)}</p>
          <p className="up-stat-sub">
            {session.gmCalls} calls · {session.gmFailures} fails · {session.gmRetries} retries · {session.gmTimeouts} timeouts
          </p>
        </div>
        {session.scenes && (
          <div className="up-stat">
            <p className="up-label">Scenes</p>
            <p className="up-stat-value">{formatMs(median(session.scenes.waitSample))}</p>
            <p className="up-stat-sub">
              median wait · {session.scenes.loads} loads
              {session.scenes.seconds > 0 ? ` · ${Math.round(session.scenes.frames / session.scenes.seconds)} fps` : ""} · {session.scenes.freezes} freezes · longest{" "}
              {formatMs(Math.max(session.scenes.longestFreezeMs, session.scenes.longestLoadFreezeMs))}
            </p>
          </div>
        )}
        <div className="up-stat">
          <p className="up-label">Technical Errors</p>
          <p className="up-stat-value">{session.errorCount}</p>
          <p className="up-stat-sub">
            {session.fatalErrorCount > 0 ? `${session.fatalErrorCount} fatal` : "No fatal errors"}
            {session.errorCategories.length > 0 ? ` · ${session.errorCategories.join(", ")}` : ""}
          </p>
        </div>
      </div>

      {/* Metadata + Encounter Progression */}
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <section className="up-panel">
          <div className="up-panel-head">
            <h2>Environment &amp; Setup</h2>
            <span className="up-small font-mono !text-xs">v{session.appVersion}</span>
          </div>
          <div className="up-panel-body space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div>
                <dt className="up-label">Installation ID</dt>
                <dd className="font-mono break-all">{session.installationId}</dd>
              </div>
              <div>
                <dt className="up-label">Save ID</dt>
                <dd className="font-mono break-all">{session.saveId}</dd>
              </div>
              <div>
                <dt className="up-label">Platform</dt>
                <dd>
                  {formatPlatform(session.os, session.arch)}
                  {session.osVersion ? ` (${session.osVersion})` : ""}
                </dd>
              </div>
              <div>
                <dt className="up-label">GPU</dt>
                <dd>{session.gpuRenderer ?? "Not reported"}</dd>
              </div>
              <div>
                <dt className="up-label">AI Provider / Model</dt>
                <dd className="font-mono">
                  {session.provider}
                  {session.model ? ` · ${session.model}` : ""}
                  {session.effort ? ` (${session.effort})` : ""}
                </dd>
              </div>
              <div>
                <dt className="up-label">Client Settings</dt>
                <dd>
                  Tier: {session.graphicsTier ?? "—"} · Speed: {session.playbackSpeed ?? "—"}
                  {session.stageMotion !== undefined ? ` · Motion ${session.stageMotion ? "on" : "off"}` : ""}
                </dd>
              </div>
            </dl>

            {session.party.length > 0 && (
              <div>
                <p className="up-label !mb-1.5">Party Composition (Pseudonymous)</p>
                <div className="flex flex-wrap gap-1.5">
                  {session.party.map((member, i) => (
                    <span key={i} className="up-tag">
                      {member.isPremade && member.premadeId ? formatSlugTitle(member.premadeId) : "Custom Hero"}
                      {member.className ? ` · ${formatSlugTitle(member.className)}` : ""} L{member.level}
                      {member.aiControlled ? " (AI)" : ""}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {installationSessions.length > 1 && (
              <div>
                <p className="up-label !mb-1.5">Other Sessions From This Installation</p>
                <ul className="space-y-1 text-xs">
                  {installationSessions
                    .filter((s) => s.sessionId !== session.sessionId)
                    .slice(0, 6)
                    .map((other) => (
                      <li key={other.sessionId} className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Link className="up-link" href={`/admin/playtesting/${encodeURIComponent(other.sessionId)}`}>
                            {formatSlugTitle(other.adventureId)}
                          </Link>
                          {other.saveId === session.saveId && <span className="up-tag is-accent">Same Save</span>}
                          <span className="up-tag">{other.launchKind}</span>
                        </div>
                        <span className="up-small font-mono !text-[11px]">
                          {other.status} · {formatDuration(other.durationMs)}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        <section className="up-panel">
          <div className="up-panel-head">
            <h2>Encounter Progression</h2>
            <span className="up-small">
              {session.encounters.length} {session.encounters.length === 1 ? "encounter" : "encounters"}
            </span>
          </div>
          {session.encounters.length === 0 ? (
            <p className="up-empty">No encounters recorded.</p>
          ) : (
            <ol className="up-list">
              {session.encounters.map((enc, idx) => (
                <li key={`${enc.encounterId}-${idx}`}>
                  <div className="!items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong style={{ color: "var(--up-strong)" }}>
                          {idx + 1}. {enc.encounterTitle || formatSlugTitle(enc.encounterId)}
                        </strong>
                        {enc.hadCombat && <span className="up-tag is-bad">Combat</span>}
                        {enc.errorCount > 0 && (
                          <span className="up-tag is-bad">
                            {enc.errorCount} {enc.errorCount === 1 ? "error" : "errors"}
                          </span>
                        )}
                      </div>
                      <p className="up-small font-mono !text-[11px]">
                        {enc.encounterId} · entered {formatTimeShort(enc.enteredAt)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono text-xs">
                      <div>{formatDuration(enc.durationMs)}</div>
                      {enc.rounds > 0 && <div className="up-small !text-[11px]">{enc.rounds}r</div>}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Unified Chronological Timeline with Technical Errors at Point of Occurrence */}
      <section className="up-panel mb-4">
        <div className="up-panel-head">
          <h2>Session Timeline &amp; Technical Errors</h2>
          <span className="up-small">
            {events.length} events · {errors.length} technical {errors.length === 1 ? "error" : "errors"}
          </span>
        </div>
        {events.length === 0 ? (
          <p className="up-empty">
            {session.hasStats ? "Timeline events have aged past the 30-day event window." : "No stats timeline (session shared via transcript-only permission)."}
          </p>
        ) : (
          <ul className="up-list">
            {events.map((ev) => {
              const err = errorByEventId.get(ev.eventId)
              return (
                <li key={ev.eventId}>
                  <div className="!block space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono" style={{ color: "var(--up-faint)" }}>
                        {formatTimeShort(ev.ts)}
                      </span>
                      <span
                        className={`up-tag ${
                          ev.type === "technical_error"
                            ? "is-bad"
                            : ev.type === "encounter_entered"
                              ? "is-accent"
                              : ev.type === "session_ended"
                                ? "is-good"
                                : ""
                        }`}
                      >
                        {ev.type}
                      </span>
                      {ev.encounterId && <span className="up-small font-mono !text-[11px]">@{ev.encounterId}</span>}
                      {ev.turnOrder !== undefined && <span className="up-small font-mono !text-[11px]">R{ev.turnOrder}</span>}
                      <span style={{ color: "var(--up-strong)" }}>{ev.summary}</span>
                    </div>

                    {err && (
                      <div
                        className="rounded border p-3 text-xs"
                        style={{
                          borderColor: "color-mix(in srgb, var(--up-bad) 40%, var(--up-line))",
                          background: "var(--up-code)",
                        }}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="up-tag is-bad">{err.category}</span>
                          <code className="up-code">{err.code}</code>
                          <span className="up-small font-mono !text-[11px]">source: {err.source}</span>
                          <span className="up-small font-mono !text-[11px]">{err.recoverable ? "recoverable" : "fatal"}</span>
                        </div>
                        <p className="mt-1.5 font-sans" style={{ color: "var(--up-strong)" }}>
                          {err.message}
                        </p>
                        {err.assetPath && (
                          <p className="up-small mt-1 font-mono !text-[11px]">Asset: {err.assetPath}</p>
                        )}
                        <p className="up-small mt-0.5 font-mono !text-[11px]">Fingerprint: {err.fingerprint}</p>
                        {(err.stack || err.contextJson) && (
                          <details className="mt-2">
                            <summary className="up-small cursor-pointer select-none">Stack &amp; sanitized context</summary>
                            {err.stack && (
                              <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
                                {err.stack}
                              </pre>
                            )}
                            {err.contextJson && (
                              <pre className="mt-1.5 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
                                {err.contextJson}
                              </pre>
                            )}
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Shared Solo Transcript (only when explicitly authorized) */}
      <section className="up-panel mb-4">
        <div className="up-panel-head">
          <h2>Shared Solo Transcript</h2>
          {transcript && (
            <div className="flex flex-wrap items-center gap-1.5">
              <a
                className="up-btn is-xs"
                href={`/api/admin/playtesting/sessions/${encodeURIComponent(session.sessionId)}/export?format=sampled`}
              >
                <Download aria-hidden="true" className="size-3.5" />
                Eval JSON (SampledRound)
              </a>
              <a
                className="up-btn is-xs"
                href={`/api/admin/playtesting/sessions/${encodeURIComponent(session.sessionId)}/export?format=regression`}
              >
                <Download aria-hidden="true" className="size-3.5" />
                Redacted Regression JSON
              </a>
              <a
                className="up-btn is-xs"
                href={`/api/admin/playtesting/sessions/${encodeURIComponent(session.sessionId)}/export?format=bench`}
              >
                <Download aria-hidden="true" className="size-3.5" />
                Bench JSON
              </a>
            </div>
          )}
        </div>
        {!session.hasTranscript ? (
          <p className="up-empty">Transcript sharing was not enabled for this session.</p>
        ) : !transcript ? (
          <p className="up-empty">Transcript has expired or could not be retrieved from private storage.</p>
        ) : (
          <div>
            <div className="up-panel-body border-b py-2.5 text-xs" style={{ borderColor: "var(--up-line)", color: "var(--up-muted)" }}>
              Solo transcript shared with explicit player consent ({transcript.rounds.length} rounds ·{" "}
              {session.transcriptBytes ? `${Math.round(session.transcriptBytes / 1024)} KB` : "—"}). Restricted to authorized admins and never automatically sent to external AI providers.
            </div>
            {transcript.rounds.map((round) => {
              const roundErrors = (transcript.errorMarkers ?? []).filter((m) => m.roundOrder === round.order)
              return (
                <div key={round.order} className="up-chronicle-round">
                  <div className="up-chronicle-round-head">
                    <span className="up-chronicle-round-num">Round {round.order}</span>
                    <span>{round.encounterTitle || formatSlugTitle(round.encounterId)}</span>
                    {round.mode && <span className={`up-tag ${round.mode === "combat" ? "is-bad" : ""}`}>{formatSlugTitle(round.mode)}</span>}
                    {round.gmLatencyMs !== undefined && <span className="font-mono text-[11px]">{formatMs(round.gmLatencyMs)}</span>}
                    {round.model && <span className="font-mono text-[11px]">{round.model}</span>}
                    {round.transition && (
                      <span className="up-tag is-accent">
                        → {formatSlugTitle(round.transition.toEncounterId)}
                      </span>
                    )}
                  </div>

                  {roundErrors.length > 0 && (
                    <div className="mb-3 space-y-1.5">
                      {roundErrors.map((marker, i) => (
                        <div
                          key={i}
                          className="rounded border px-3 py-2 text-xs"
                          style={{
                            borderColor: "color-mix(in srgb, var(--up-bad) 45%, var(--up-line))",
                            background: "var(--up-code)",
                          }}
                        >
                          <span className="up-tag is-bad mr-1.5">{marker.category}</span>
                          <code className="up-code mr-2">{marker.code}</code>
                          <span>{marker.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="up-chronicle-body">
                    {round.story.map((beat, idx) => {
                      if (beat.kind === "reply") {
                        return (
                          <div key={idx} className="up-chronicle-reply">
                            <p className="up-chronicle-reply-who">{nameOf(beat.character)} · Player</p>
                            <p className="up-chronicle-reply-text">{beat.text}</p>
                          </div>
                        )
                      }
                      if (beat.kind === "roll") {
                        const tone = beat.attack?.critical ? "is-crit" : beat.success ? "is-good" : "is-bad"
                        return (
                          <div key={idx} className={`up-chronicle-roll ${tone}`}>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span>
                                <strong style={{ color: "var(--up-strong)" }}>{beat.name || nameOf(beat.character)}</strong> · {beat.check}
                              </span>
                              <span className="font-mono text-xs">
                                d20={beat.natural} → {beat.total} vs {beat.dc} ({beat.success ? "Success" : "Failure"})
                              </span>
                            </div>
                          </div>
                        )
                      }
                      if (beat.kind === "feature") {
                        return (
                          <div key={idx} className="up-chronicle-feature">
                            <strong style={{ color: "var(--up-strong)" }}>
                              {nameOf(beat.character)} · {beat.name}:
                            </strong>{" "}
                            {beat.text}
                          </div>
                        )
                      }
                      if (beat.kind === "line") {
                        return (
                          <p key={idx} className="up-chronicle-prose">
                            <strong style={{ color: "var(--up-strong)" }}>{nameOf(beat.speaker)}:</strong> “{beat.text}”
                          </p>
                        )
                      }
                      if (beat.kind === "action" || beat.kind === "narration") {
                        return (
                          <p key={idx} className="up-chronicle-prose">
                            {beat.text}
                          </p>
                        )
                      }
                      return null
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Explicitly Linked Player Feedback */}
      <section className="up-panel">
        <div className="up-panel-head">
          <h2>Related Player Feedback</h2>
          <Link href="/admin/feedback">All Feedback</Link>
        </div>
        {relatedFeedback.length === 0 ? (
          <p className="up-empty">No player feedback notes were explicitly linked to this session.</p>
        ) : (
          <ul className="up-list">
            {relatedFeedback.map((note) => (
              <li key={note.id}>
                <div className="!block space-y-2">
                  <div className="up-small flex flex-wrap items-center gap-2">
                    <span>{formatTimestamp(note.createdAt)}</span>
                    <span className="up-pill capitalize">{note.kind}</span>
                    {note.rating !== undefined && (
                      <span style={{ color: "var(--up-warn)" }}>
                        {"★".repeat(note.rating) + "☆".repeat(Math.max(0, 5 - note.rating))}
                      </span>
                    )}
                  </div>
                  {note.message && <p className="whitespace-pre-wrap">{note.message}</p>}
                  {note.broke && (
                    <p className="whitespace-pre-wrap text-sm">
                      <span className="up-small">What Broke: </span>
                      {note.broke}
                    </p>
                  )}
                  {note.diagnostics && (
                    <details className="rounded border p-2" style={{ borderColor: "var(--up-line)", background: "var(--up-code)" }}>
                      <summary className="up-small cursor-pointer">Attached Sanitized Diagnostics</summary>
                      <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs">{note.diagnostics}</pre>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
