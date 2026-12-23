import type { User } from "@clerk/nextjs/server"
import { clerkClient } from "@clerk/nextjs/server"
import { hostSeenOnline } from "@d20/gm-core/host/table"
import { ArrowLeft, ExternalLink } from "@d20/ui/pen-icons"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminConfigMessage } from "@/components/admin/admin-config-message"
import { CopyEmailButton } from "@/components/admin/copy-email-button"
import { LedgerHead } from "@/components/layout/ledger-page"
import { api } from "@/convex/_generated/api"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { buildAdminAdventureSummary, formatDuration, formatSlugTitle } from "@/lib/admin/adventure-summary"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Game Summary · Admin" }

const nameOf = (user: User | undefined, fallback?: string) =>
  user
    ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || user.emailAddresses[0]?.emailAddress || user.id
    : fallback || "Unknown"

const formatTimestamp = (ms: number) =>
  new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Chicago",
  })

const formatTimeShort = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Chicago",
  })

const agoShort = (ms: number, now: number) => {
  const minutes = Math.round((now - ms) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

const formatJobDuration = (ms: number | null) => {
  if (ms === null || ms < 0) return "—"
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

const jobStatusTone = {
  done: "is-good",
  failed: "is-bad",
  running: "is-accent",
  queued: "is-warn",
} as const

const statusTone = {
  active: "is-accent",
  completed: "is-good",
  waitingForPlayers: "",
} as const

const statusLabel = {
  active: "Active",
  completed: "Completed",
  waitingForPlayers: "Waiting",
} as const

const partyStatusTone = {
  active: "is-good",
  bloodied: "is-warn",
  unconscious: "is-bad",
  stable: "is-warn",
  dead: "is-bad",
  fled: "",
} as const

const partyStatusLabel = {
  active: "Healthy",
  bloodied: "Bloodied",
  unconscious: "Unconscious",
  stable: "Stable",
  dead: "Dead",
  fled: "Fled",
} as const

export default async function AdminAdventureSummaryPage(props: { params: Promise<{ adventureId: string }> }) {
  const { isAdmin, requiresSetup } = await requireAdmin()
  if (requiresSetup) {
    return (
      <div className="max-w-2xl py-12">
        <AdminConfigMessage />
      </div>
    )
  }
  if (!isAdmin) return <LedgerHead title="Access Denied" />

  const { adventureId } = await props.params
  const id = adventureId as Id<"adventures">
  const adventure = (await convex.query(api.adventure.getAdventureById, { adventureId: id }).catch(() => null)) as Doc<"adventures"> | null
  if (!adventure) return notFound()

  const [turns, chat, hostDetail] = await Promise.all([
    convex.query(api.adventure.getTurnsByAdventure, { adventureId: id }).catch(() => [] as Doc<"turns">[]),
    convex.query(api.chat.getRecent, { adventureId: id, limit: 100 }).catch(() => [] as Doc<"chat_messages">[]),
    adventure.host
      ? convex.query(api.hosting.adminHostDetail, { adventureId: id }).catch(() => null)
      : Promise.resolve(null),
  ])

  const userIds = Array.from(
    new Set([
      adventure.ownerId,
      ...(adventure.host ? [adventure.host.userId] : []),
      ...(adventure.host?.requests ?? []).map((r) => r.userId),
      ...(adventure.playerIds ?? []),
      ...(adventure.players ?? []).map((p) => p.userId),
      ...turns.flatMap((t) => t.characters.map((c) => c.userId).filter((u): u is string => Boolean(u))),
    ])
  )
  const users = userIds.length
    ? await clerkClient()
        .then((client) => client.users.getUserList({ userId: userIds, limit: 100 }))
        .then((res) => res.data)
        .catch(() => [] as User[])
    : []
  const userMap = new Map(users.map((user) => [user.id, user]))

  const now = Date.now()
  const summary = buildAdminAdventureSummary(adventure, turns)
  const status = adventure.status ?? "active"
  const owner = userMap.get(adventure.ownerId)
  const ownerName = nameOf(owner, adventure.ownerId)
  const ownerEmail = owner?.primaryEmailAddress?.emailAddress ?? owner?.emailAddresses[0]?.emailAddress
  const hostUser = adventure.host ? userMap.get(adventure.host.userId) : undefined
  const hostName = adventure.host ? nameOf(hostUser, adventure.host.userId) : null
  const hostEmail = hostUser?.primaryEmailAddress?.emailAddress ?? hostUser?.emailAddresses[0]?.emailAddress
  const hostSeenAt = hostDetail?.seenAt ?? adventure.host?.seenAt ?? null
  const hostOnline = adventure.host ? hostSeenOnline(hostSeenAt ?? undefined, now) : false
  const hostJobs = hostDetail?.jobs ?? []
  const failedJobs = hostJobs.filter((j) => j.status === "failed")
  const activeJobs = hostJobs.filter((j) => j.status === "running" || j.status === "queued")
  const timedJobs = hostJobs.filter((j) => typeof j.startedAt === "number" && typeof j.finishedAt === "number" && j.finishedAt >= j.startedAt)
  const avgJobMs = timedJobs.length
    ? Math.round(timedJobs.reduce((sum, j) => sum + ((j.finishedAt ?? 0) - (j.startedAt ?? 0)), 0) / timedJobs.length)
    : null
  const hostAttentionJobs = hostJobs.filter((j) => j.status === "failed" || j.status === "running" || j.status === "queued")
  const stageHref = `/settings/${adventure.settingId}/${adventure.planId}/${adventure._id}`
  const passRate = summary.stats.rolls > 0 ? Math.round((summary.stats.rollsPassed / summary.stats.rolls) * 100) : null
  const hasWorldDetails =
    summary.scenes.length > 0 ||
    summary.world.deadNpcs.length > 0 ||
    summary.world.flags.length > 0 ||
    summary.world.attitudes.length > 0 ||
    summary.world.knowledge.length > 0 ||
    summary.world.crimes.length > 0

  return (
    <>
      <div className="mb-3">
        <Link href="/admin/adventures" className="up-back items-center">
          <ArrowLeft className="size-4" />
          Games
        </Link>
      </div>

      <LedgerHead
        title={adventure.title || formatSlugTitle(adventure.planId)}
        subtitle={
          <>
            <span className={`up-pill ${statusTone[status]}`}>{statusLabel[status]}</span>
            {(adventure.runType ?? "campaign") === "practice" && <span className="up-pill is-warn">Practice</span>}
            {adventure.host && <span className="up-pill">Hosted</span>}
            {hostOnline && <span className="up-pill is-good">Host Online</span>}
            {failedJobs.length > 0 && (
              <span className="up-pill is-bad">
                {failedJobs.length} GM {failedJobs.length === 1 ? "error" : "errors"}
              </span>
            )}
            {adventure.difficulty && adventure.difficulty !== "balanced" && (
              <span className="up-pill">{formatSlugTitle(adventure.difficulty)}</span>
            )}
            <span>Started {formatTimestamp(adventure.startedAt || adventure.createdAt)}</span>
            <span className="font-mono text-xs">{adventure._id}</span>
          </>
        }
        actions={
          <a className="up-btn is-xs" href={stageHref} target="_blank" rel="noopener noreferrer">
            View Replay
            <ExternalLink />
          </a>
        }
      />

      <div className="up-stats">
        <div className="up-stat">
          <p className="up-label">Rounds</p>
          <p className="up-stat-value">{summary.stats.rounds}</p>
          <p className="up-stat-sub">
            {summary.stats.scenes} {summary.stats.scenes === 1 ? "scene" : "scenes"}
            {summary.stats.combatRounds > 0 ? ` · ${summary.stats.combatRounds} combat` : ""}
          </p>
        </div>
        <div className="up-stat">
          <p className="up-label">Player Inputs</p>
          <p className="up-stat-value">{summary.stats.playerInputs}</p>
          <p className="up-stat-sub inline-flex items-center gap-1" title={ownerEmail}>
            <span>Owner: {ownerName}</span>
            {ownerEmail && <CopyEmailButton email={ownerEmail} />}
          </p>
        </div>
        <div className="up-stat">
          <p className="up-label">Dice Rolls</p>
          <p className="up-stat-value">{summary.stats.rolls}</p>
          <p className="up-stat-sub">
            {passRate !== null ? `${summary.stats.rollsPassed} passed (${passRate}%)` : "No rolls yet"}
            {summary.stats.criticalHits > 0 ? ` · ${summary.stats.criticalHits} crit` : ""}
          </p>
        </div>
        <div className="up-stat">
          <p className="up-label">Duration</p>
          <p className="up-stat-value">{formatDuration(summary.stats.durationMs)}</p>
          <p className="up-stat-sub truncate">{summary.stats.pendingNote ?? summary.stats.currentScene ?? formatSlugTitle(adventure.planId)}</p>
        </div>
      </div>

      {adventure.host && (
        <section className="up-panel mb-4">
          <div className="up-panel-head">
            <h2>Host &amp; Table</h2>
            <div className="flex flex-wrap items-center gap-2">
              {hostOnline ? (
                <span className="up-pill is-good">Host Online</span>
              ) : hostSeenAt ? (
                <span className="up-small" title={formatTimestamp(hostSeenAt)}>
                  Last seen {agoShort(hostSeenAt, now)}
                </span>
              ) : (
                <span className="up-small">No heartbeat recorded</span>
              )}
              {hostDetail?.device?.revokedAt && <span className="up-pill is-bad">Device Revoked</span>}
            </div>
          </div>
          <div className="up-panel-body space-y-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <div className="inline-flex items-center gap-1.5">
                <span className="up-small">Host:</span>
                <strong style={{ color: "var(--up-strong)" }}>{hostName}</strong>
                {hostEmail && (
                  <span className="up-small inline-flex items-center gap-1 !text-xs">
                    <span>({hostEmail})</span>
                    <CopyEmailButton email={hostEmail} />
                  </span>
                )}
              </div>
              <div>
                <span className="up-small">Device: </span>
                <span className="font-mono text-xs">{hostDetail?.device?.name ?? "Desktop app"}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="up-tag">{adventure.spotlight === "order" ? "Turn Order" : "Open Spotlight"}</span>
                <span className="up-tag">{adventure.host.voice ? `Voice: ${adventure.host.voice}` : "Voice Off"}</span>
                {adventure.host.portraitPolicy && <span className="up-tag">Portraits: {formatSlugTitle(adventure.host.portraitPolicy)}</span>}
                {adventure.host.figurePolicy && <span className="up-tag">3D Figures: {formatSlugTitle(adventure.host.figurePolicy)}</span>}
                {(adventure.host.open ?? 0) > 0 && <span className="up-tag">{adventure.host.open} open seats</span>}
              </div>
            </div>

            {(hostDetail?.previousAdventure || hostDetail?.nextAdventure) && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="up-label !mb-0">Campaign Chain</span>
                {hostDetail.previousAdventure && (
                  <Link href={`/admin/adventures/${hostDetail.previousAdventure._id}`} className="up-link">
                    ← Continued from {hostDetail.previousAdventure.title || formatSlugTitle(hostDetail.previousAdventure.planId)}
                  </Link>
                )}
                {hostDetail.nextAdventure && (
                  <Link href={`/admin/adventures/${hostDetail.nextAdventure._id}`} className="up-link">
                    Continued into {hostDetail.nextAdventure.title || formatSlugTitle(hostDetail.nextAdventure.planId)} →
                  </Link>
                )}
              </div>
            )}

            {(adventure.host.requests ?? []).length > 0 && (
              <div>
                <p className="up-label !mb-2">Join Requests</p>
                <div className="flex flex-wrap gap-1.5">
                  {(adventure.host.requests ?? []).map((req, idx) => (
                    <span
                      key={`${req.userId}-${idx}`}
                      className={`up-tag ${req.status === "pending" ? "is-warn" : "is-bad"}`}
                      title={req.note ?? req.hook}
                    >
                      {req.player} ({req.name}) · {req.status}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {hostJobs.length > 0 && (
              <div className="space-y-2 border-t pt-3" style={{ borderColor: "var(--up-line)" }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="up-label !mb-0">Host GM Jobs (last {hostJobs.length})</p>
                  <span className="up-small font-mono !text-xs">
                    {failedJobs.length} failed · {activeJobs.length} active
                    {avgJobMs !== null ? ` · avg ${formatJobDuration(avgJobMs)}` : ""}
                  </span>
                </div>

                {hostAttentionJobs.length > 0 && (
                  <ul className="space-y-1.5">
                    {hostAttentionJobs.slice(0, 5).map((job) => (
                      <li key={job._id} className="up-well px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5">
                            <span className={`up-tag ${jobStatusTone[job.status]}`}>{job.status}</span>
                            <strong style={{ color: "var(--up-strong)" }}>{job.kind}</strong>
                            {job.figureMode && <span className="up-small">({job.figureMode})</span>}
                            {job.progress && <span className="up-small">· {job.progress}</span>}
                          </span>
                          <span className="up-small font-mono !text-[11px]" title={formatTimestamp(job.createdAt)}>
                            {agoShort(job.finishedAt ?? job.createdAt, now)}
                          </span>
                        </div>
                        {job.error && (
                          <p className="mt-1 font-mono text-[11px]" style={{ color: "var(--up-bad)" }}>
                            {job.error}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <details className="text-xs">
                  <summary className="up-link cursor-pointer select-none">View all {hostJobs.length} recent GM jobs</summary>
                  <div className="up-table mt-2">
                    <table>
                      <thead>
                        <tr>
                          <th>Kind</th>
                          <th>Status</th>
                          <th>Duration</th>
                          <th>Detail</th>
                          <th align="right">When</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hostJobs.map((job) => {
                          const dur =
                            typeof job.startedAt === "number" && typeof job.finishedAt === "number"
                              ? job.finishedAt - job.startedAt
                              : null
                          return (
                            <tr key={job._id}>
                              <td className="whitespace-nowrap font-mono text-xs">
                                {job.kind}
                                {job.figureMode ? `:${job.figureMode}` : ""}
                              </td>
                              <td className="whitespace-nowrap">
                                <span className={`up-tag ${jobStatusTone[job.status]}`}>{job.status}</span>
                              </td>
                              <td className="whitespace-nowrap font-mono text-xs">{formatJobDuration(dur)}</td>
                              <td className="text-xs">
                                {job.error ? (
                                  <span className="font-mono" style={{ color: "var(--up-bad)" }}>
                                    {job.error}
                                  </span>
                                ) : job.progress ? (
                                  <span className="up-small">{job.progress}</span>
                                ) : (
                                  <span className="up-small">—</span>
                                )}
                              </td>
                              <td align="right" className="whitespace-nowrap font-mono text-xs" title={formatTimestamp(job.createdAt)}>
                                {agoShort(job.createdAt, now)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>
            )}
          </div>
        </section>
      )}

      {summary.world.summaryMarkdown && (
        <section className="up-panel mb-4">
          <div className="up-panel-head">
            <h2>Adventure Summary</h2>
          </div>
          <div className="up-panel-body up-prose">
            {summary.world.summaryMarkdown
              .split(/\n{2,}/)
              .map((paragraph) => paragraph.trim())
              .filter(Boolean)
              .map((paragraph, index) => (
                <p key={index} className="!mb-3 last:!mb-0 !text-[15.5px]">
                  {paragraph}
                </p>
              ))}
          </div>
        </section>
      )}

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <section className="up-panel">
          <div className="up-panel-head">
            <h2>Party</h2>
            <span className="up-small">
              {summary.party.length} {summary.party.length === 1 ? "hero" : "heroes"}
            </span>
          </div>
          {summary.party.length === 0 ? (
            <p className="up-empty">No heroes seated</p>
          ) : (
            <ul className="up-list">
              {summary.party.map((member) => {
                const player = member.userId ? userMap.get(member.userId) : undefined
                const playerEmail = player?.primaryEmailAddress?.emailAddress ?? player?.emailAddresses[0]?.emailAddress
                return (
                  <li key={member.id}>
                    <div className="!items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong style={{ color: "var(--up-strong)" }}>{member.name}</strong>
                          {member.aiControlled ? (
                            <span className="up-tag">AI</span>
                          ) : (
                            <span className="up-small inline-flex items-center gap-1 !text-xs" title={playerEmail}>
                              <span>{nameOf(player, member.userId)}</span>
                              {playerEmail && <CopyEmailButton email={playerEmail} />}
                            </span>
                          )}
                        </div>
                        {member.subtitle && <p className="up-small mt-0.5 !text-xs">{member.subtitle}</p>}
                        {member.conditions.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {member.conditions.map((cond) => (
                              <span key={cond} className="up-tag is-warn">
                                {cond}
                              </span>
                            ))}
                          </div>
                        )}
                        {member.pending && <p className="up-small mt-1 !text-xs">{member.pending}</p>}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {member.hp ? (
                          <span className="font-mono text-xs" style={{ color: "var(--up-strong)" }}>
                            {member.hp.current}/{member.hp.maximum} HP
                          </span>
                        ) : typeof member.healthPercent === "number" ? (
                          <span className="font-mono text-xs" style={{ color: "var(--up-strong)" }}>
                            {member.healthPercent}% HP
                          </span>
                        ) : null}
                        <span className={`up-tag ${partyStatusTone[member.status]}`}>{partyStatusLabel[member.status]}</span>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="up-panel">
          <div className="up-panel-head">
            <h2>Journey &amp; World</h2>
            {summary.stats.models.length > 0 && (
              <span className="up-small font-mono !text-xs">{summary.stats.models.join(", ")}</span>
            )}
          </div>
          {!hasWorldDetails ? (
            <p className="up-empty">No scenes played yet</p>
          ) : (
            <div className="up-panel-body space-y-4">
              {summary.scenes.length > 0 && (
                <div>
                  <p className="up-label !mb-2">Scenes Visited</p>
                  <ol className="space-y-1.5 font-sans text-sm">
                    {summary.scenes.map((scene, index) => (
                      <li key={scene.key} className="flex flex-wrap items-center justify-between gap-2">
                        <a href={`#scene-${scene.key}`} className="up-link">
                          {index + 1}. {scene.title}
                        </a>
                        <span className="flex items-center gap-1.5">
                          {scene.hadCombat && <span className="up-tag is-bad">Combat</span>}
                          <span className="up-small font-mono !text-xs">
                            {scene.firstRound === scene.lastRound ? `R${scene.firstRound}` : `R${scene.firstRound}–${scene.lastRound}`}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {summary.world.deadNpcs.length > 0 && (
                <div>
                  <p className="up-label !mb-2">Fallen NPCs</p>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.world.deadNpcs.map((npc) => (
                      <span key={npc.id} className="up-tag is-bad">
                        {npc.name} · R{npc.round}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {summary.world.flags.length > 0 && (
                <div>
                  <p className="up-label !mb-2">World Flags</p>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.world.flags.map((flag) => (
                      <span key={flag.key} className="up-tag is-accent">
                        {flag.value === "true" ? flag.key : `${flag.key}: ${flag.value}`}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {summary.world.attitudes.length > 0 && (
                <div>
                  <p className="up-label !mb-2">NPC Attitudes</p>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.world.attitudes.map((entry) => (
                      <span
                        key={entry.name}
                        className={`up-tag ${
                          entry.attitude === "Friendly" || entry.attitude === "Helpful"
                            ? "is-good"
                            : entry.attitude === "Hostile" || entry.attitude === "Unfriendly"
                              ? "is-bad"
                              : ""
                        }`}
                      >
                        {entry.name}: {entry.attitude}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {summary.world.knowledge.length > 0 && (
                <div>
                  <p className="up-label !mb-2">Discovered Knowledge</p>
                  <ul className="space-y-1.5 font-sans text-xs">
                    {summary.world.knowledge.map((fact) => (
                      <li key={fact.id} className="leading-relaxed">
                        <span>{fact.text}</span>
                        {fact.knowers.length > 0 && <span className="up-small ml-1.5 !text-[11px]">({fact.knowers.join(", ")})</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {summary.world.crimes.length > 0 && (
                <div>
                  <p className="up-label !mb-2">Incidents</p>
                  <ul className="space-y-1 font-sans text-xs">
                    {summary.world.crimes.map((crime, index) => (
                      <li key={index}>
                        <strong>{crime.offender}</strong> · {crime.offense} ({crime.status})
                        {crime.note ? ` — ${crime.note}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="up-panel">
        <div className="up-panel-head">
          <h2>Chronicle</h2>
          <span className="up-small">
            {summary.stats.rounds} {summary.stats.rounds === 1 ? "round" : "rounds"}
          </span>
        </div>
        {summary.scenes.length === 0 ? (
          <p className="up-empty">This game has no turns yet.</p>
        ) : (
          <div>
            {summary.scenes.map((scene) => (
              <div key={scene.key} id={`scene-${scene.key}`} className="up-chronicle-scene scroll-mt-20">
                <div className="up-chronicle-scene-head">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3>{scene.title}</h3>
                    {scene.hadCombat && <span className="up-tag is-bad">Combat</span>}
                  </div>
                  <span className="up-small font-mono !text-xs">
                    {scene.firstRound === scene.lastRound ? `Round ${scene.firstRound}` : `Rounds ${scene.firstRound}–${scene.lastRound}`}
                  </span>
                </div>

                {scene.rounds.map((round) => (
                  <div key={round.id} className="up-chronicle-round">
                    <div className="up-chronicle-round-head">
                      <span className="up-chronicle-round-num">Round {round.order}</span>
                      {round.mode && <span className={`up-tag ${round.mode === "combat" ? "is-bad" : ""}`}>{formatSlugTitle(round.mode)}</span>}
                      <span>{formatTimeShort(round.createdAt)}</span>
                      {round.model && <span className="font-mono text-[11px]">{round.model}</span>}
                    </div>

                    {round.entries.length === 0 ? (
                      <p className="up-small italic">No story beats recorded in this round.</p>
                    ) : (
                      <div className="up-chronicle-body">
                        {round.entries.map((entry, idx) => {
                          if (entry.kind === "reply") {
                            return (
                              <div key={idx} className="up-chronicle-reply">
                                <p className="up-chronicle-reply-who">{entry.actor} · Player</p>
                                <p className="up-chronicle-reply-text">{entry.text}</p>
                              </div>
                            )
                          }
                          if (entry.kind === "roll") {
                            const tone = entry.critical ? "is-crit" : entry.success ? "is-good" : "is-bad"
                            return (
                              <div key={idx} className={`up-chronicle-roll ${tone}`}>
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <span>
                                    <strong style={{ color: "var(--up-strong)" }}>{entry.actor}</strong> · {entry.check}
                                  </span>
                                  <span className="flex flex-wrap items-center gap-2 font-mono text-xs">
                                    <span>
                                      {entry.formula} vs {entry.target}
                                    </span>
                                    <span className={`up-tag ${entry.success ? "is-good" : "is-bad"}`}>{entry.verdict}</span>
                                  </span>
                                </div>
                                {entry.details.length > 0 && (
                                  <p className="up-small mt-1 !text-xs">{entry.details.join(" · ")}</p>
                                )}
                              </div>
                            )
                          }
                          if (entry.kind === "feature") {
                            return (
                              <div key={idx} className="up-chronicle-feature">
                                <p className="m-0">
                                  <strong style={{ color: "var(--up-strong)" }}>
                                    {entry.actor} · {entry.name}:
                                  </strong>{" "}
                                  {entry.text}
                                </p>
                                {entry.details.length > 0 && (
                                  <p className="up-small mt-1 !text-xs">{entry.details.join(" · ")}</p>
                                )}
                              </div>
                            )
                          }
                          return (
                            <p key={idx} className="up-chronicle-prose">
                              {entry.privateLabel && <span className="up-tag is-accent mr-2 align-middle">{entry.privateLabel}</span>}
                              {entry.text}
                            </p>
                          )
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

      {chat.length > 0 && (
        <section className="up-panel mt-4">
          <div className="up-panel-head">
            <h2>Table Chat</h2>
            <span className="up-small">{chat.length} messages</span>
          </div>
          <ul className="up-list">
            {chat.map((msg) => (
              <li key={msg._id}>
                <div className="!block">
                  <p className="up-small !text-xs">
                    <strong style={{ color: "var(--up-strong)" }}>{msg.characterName ? `${msg.characterName} (${msg.username})` : msg.username}</strong>
                    {" · "}
                    {formatTimestamp(msg.createdAt)}
                  </p>
                  <p className="mt-1 font-sans text-sm">{msg.content}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
