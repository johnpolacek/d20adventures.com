import type { User } from "@clerk/nextjs/server"
import { clerkClient } from "@clerk/nextjs/server"
import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { getAllAdventuresAdmin } from "@/app/_actions/admin/get-all-adventures"
import { AdminConfigMessage } from "@/components/admin/admin-config-message"
import { AiBudget } from "@/components/admin/ai-budget"
import { DemoSteps, demoPeople, demoPeopleShown } from "@/components/admin/demo-steps"
import { LedgerHead } from "@/components/layout/ledger-page"
import { api } from "@/convex/_generated/api"
import { formatSlugTitle } from "@/lib/admin/adventure-summary"
import {
  type AdminAdventureRow,
  type AdminHostJobRollup,
  applyGamesFilters,
  buildAdventureFacets,
  enrichAdminGames,
  filterByView,
  filterOutAdminGames,
} from "@/lib/admin/hosted-games"
import { getAdminUserIds, requireAdmin } from "@/lib/auth-utils"
import { listQueue } from "@/lib/content-queue/store"
import { convex } from "@/lib/convex/server"
import { getDesktopReleaseDownloads, summarizeDesktopMetrics } from "@/lib/desktop/releases"
import { demoAdventure } from "@/lib/wiki-adventures/local-runtime"
import { listFeedback } from "@/lib/feedback/store"
import { budgetToday } from "@/lib/gm-server/budget"
import { cn } from "@d20/ui/utils"

export const dynamic = "force-dynamic"
export const metadata: Metadata = {
  title: "Admin Dashboard",
  description: "D20 Admin Dashboard",
}

const DAY = 86_400_000

const ago = (ms: number, now: number) => {
  const minutes = Math.round((now - ms) / 60000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours}h`
  return `${Math.round(hours / 24)}d`
}

const nameOf = (user: User | undefined, fallbackId: string) =>
  user
    ? [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.username ||
      user.primaryEmailAddress?.emailAddress ||
      user.emailAddresses[0]?.emailAddress ||
      user.id
    : fallbackId

const safe = <T,>(work: () => Promise<T>) =>
  work().catch((error) => {
    console.error("[admin] dashboard data failed", error)
    return null
  })

async function userStats() {
  const client = await clerkClient()
  const [count, newest] = await Promise.all([client.users.getCount(), client.users.getUserList({ orderBy: "-created_at", limit: 50 })])
  return { count, week: newest.data.filter((u) => u.createdAt > Date.now() - 7 * DAY).length }
}

async function fetchUsersById(userIds: string[]): Promise<Map<string, User>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)))
  if (unique.length === 0) return new Map()
  const client = await clerkClient()
  const { data } = await client.users.getUserList({ userId: unique.slice(0, 100), limit: 100 }).catch(() => ({ data: [] as User[] }))
  return new Map(data.map((u) => [u.id, u]))
}

type Tone = "accent" | "good" | "warn" | "bad" | "plain"
function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={cn("up-pill", tone !== "plain" && `is-${tone}`)}>{children}</span>
}

function Panel({ title, href, action, id, className, children }: { title: string; href?: string; action?: string; id?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={cn("up-panel scroll-mt-20", className)}>
      <div className="up-panel-head">
        <h2>{title}</h2>
        {href && <Link href={href}>{action ?? "View All"}</Link>}
      </div>
      {children}
    </section>
  )
}

function Stat({ label, value, sub, href, children }: { label: string; value: string | number; sub?: ReactNode; href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="up-stat">
      <p className="up-label">{label}</p>
      <p className="up-stat-value">{value}</p>
      {sub && <p className="up-stat-sub">{sub}</p>}
      {children}
    </Link>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className="up-empty">{children}</p>
const Unavailable = () => <Empty>Unavailable</Empty>

const statusTone = { active: "accent", completed: "good", waitingForPlayers: "plain" } as const
const statusLabel = { active: "Active", completed: "Completed", waitingForPlayers: "Waiting" } as const
const soloStatusTone = { active: "accent", completed: "good", interrupted: "plain" } as const
const soloStatusLabel = { active: "Active", completed: "Completed", interrupted: "Ended" } as const

export default async function AdminPage() {
  const { isAdmin, requiresSetup, userId: adminUserId } = await requireAdmin()

  if (requiresSetup) {
    return (
      <div className="max-w-2xl py-12">
        <AdminConfigMessage />
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="up-main py-16">
        <LedgerHead title="Access Denied" />
        <p className="up-prose">You don&apos;t have permission to access this page. Please contact an administrator if you believe this is an error.</p>
      </div>
    )
  }

  const local = process.env.NODE_ENV === "development"
  const now = Date.now()
  const since30dDay = new Date(now - 30 * DAY).toISOString().slice(0, 10)
  const since7dDay = new Date(now - 7 * DAY).toISOString().slice(0, 10)

  const [budget, rawGames, hostSummary, playtestingData, rawDesktopMetrics, releaseDownloads, feedback, users, rawSteps] = await Promise.all([
    budgetToday().catch(() => null),
    safe(getAllAdventuresAdmin),
    safe(() => convex.query(api.hosting.adminHostSummary, {})),
    safe(() => convex.query(api.playtesting.adminDashboardData, { isSynthetic: false, sinceMs: 0, limit: 200 })),
    safe(() => convex.query(api.playtesting.adminDesktopMetrics, { sinceDay: since30dDay, limit: 500 })),
    safe(() => getDesktopReleaseDownloads()),
    safe(() => listFeedback()),
    safe(userStats),
    safe(() => convex.query(api.demoSteps.adminSteps, { sinceDay: since30dDay })),
  ])

  const hiddenUserIds = getAdminUserIds()
  if (adminUserId) hiddenUserIds.add(adminUserId)

  const linkedDevices = (hostSummary?.devices ?? []).filter((d) => !hiddenUserIds.has(d.userId))
  const activeDevicesWeek = linkedDevices.filter((d) => (d.lastSeenAt ?? d.createdAt) > now - 7 * DAY).length

  const soloSessions = playtestingData?.sessions ?? null
  const optedInInstalls = playtestingData?.installations ?? null
  const soloThisWeek = soloSessions?.filter((s) => s.lastEventAt > now - 7 * DAY).length ?? 0
  const soloRecent = soloSessions?.slice(0, 6) ?? null
  const desktopMetrics = rawDesktopMetrics ? summarizeDesktopMetrics(rawDesktopMetrics, since7dDay) : null

  const detectedProviders = new Map<string, number>()
  for (const inst of optedInInstalls ?? []) {
    for (const provider of inst.detectedProviders ?? []) {
      detectedProviders.set(provider, (detectedProviders.get(provider) ?? 0) + 1)
    }
  }
  const providerSummary = Array.from(detectedProviders.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => `${name} ${count}`)
    .join(" · ")

  const presenceMap = new Map((hostSummary?.presence ?? []).map((row) => [row.adventureId, row.seenAt]))
  const jobsMap = new Map<string, AdminHostJobRollup>((hostSummary?.jobs ?? []).map((row) => [row.adventureId, row]))
  const games = rawGames ? filterOutAdminGames(rawGames as AdminAdventureRow[], hiddenUserIds) : null
  const enriched = games ? enrichAdminGames(games, { presenceMap, jobsMap, now }) : null

  const hostedPlayed = enriched ? applyGamesFilters(enriched, { view: "hosted-played" }) : null
  const hostedAll = enriched ? applyGamesFilters(enriched, { view: "hosted-all" }) : null
  const demoGames = enriched ? filterByView(enriched, "demo") : null
  const hostedShown = hostedPlayed && hostedPlayed.length > 0 ? hostedPlayed.slice(0, 8) : (hostedAll?.slice(0, 8) ?? null)
  const hostedFacets = hostedPlayed ? buildAdventureFacets(hostedPlayed) : []
  const hostedOnline = hostedAll?.filter((g) => g.isOnline).length ?? 0
  const hostedThisWeek = hostedPlayed?.filter((g) => g.lastActivityAt > now - 7 * DAY).length ?? 0
  const demoThisWeek = demoGames?.filter((g) => g.adventure.startedAt > now - 7 * DAY).length ?? 0

  const hostUserMap = hostedShown?.length
    ? await fetchUsersById(hostedShown.map((g) => g.adventure.host?.userId ?? g.adventure.ownerId))
    : new Map<string, User>()

  // Everyone who finished the solo demo in 30 days, or took a step after it, without the admins.
  const soloDemo = demoAdventure("realm-of-myr")?.planId
  const finishedDemo = (demoGames ?? []).map((g) => g.adventure).filter((a) => a.planId === soloDemo && a.status === "completed" && (a.endedAt ?? a.updatedAt ?? a.createdAt) > now - 30 * DAY)
  const afterDemo = rawSteps && games ? demoPeople(finishedDemo, rawSteps.players.filter((row) => !hiddenUserIds.has(row.userId))) : null
  const demoUsers = afterDemo ? await fetchUsersById(demoPeopleShown(afterDemo)) : new Map<string, User>()

  const notes = [...(feedback ?? [])].sort((a, b) => b.createdAt - a.createdAt)
  const rated = notes.filter((row) => row.rating !== undefined)
  const average = rated.length ? (rated.reduce((sum, row) => sum + (row.rating ?? 0), 0) / rated.length).toFixed(1) : "–"
  // Open items first by how far along they are, then by their rank in the queue, each with its next unposted day.
  const today = new Date().toISOString().slice(0, 10)
  const stage = { scheduled: 0, draft: 1, idea: 2 } as const
  const queue = local
    ? listQueue()
        .filter((item) => item.status in stage)
        .map((item) => ({
          item,
          next: Object.entries(item.schedule)
            .filter(([platform, day]) => day >= today && !item.posted[platform])
            .sort((a, b) => a[1].localeCompare(b[1]))[0],
        }))
        .sort((a, b) => stage[a.item.status as keyof typeof stage] - stage[b.item.status as keyof typeof stage] || a.item.rank - b.item.rank)
    : []
  const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", day: "numeric" })

  return (
    <>
      <LedgerHead title="Overview" subtitle={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/Chicago" })} />

      <div className="up-stats">
        <Stat
          href="/admin/playtesting"
          label="Solo Desktop"
          value={soloSessions ? soloSessions.length : "–"}
          sub={
            soloSessions && (
              <>
                <span className="up-good">{soloThisWeek} this week</span>
                {optedInInstalls ? ` · ${optedInInstalls.length} opted-in` : ""}
                {releaseDownloads ? ` · ${releaseDownloads.totalDownloads} dl` : ""}
              </>
            )
          }
        />
        <Stat
          href="/admin/adventures"
          label="Hosted Multiplayer"
          value={hostedPlayed ? hostedPlayed.length : "–"}
          sub={
            hostedPlayed && (
              <>
                {hostedOnline > 0 ? (
                  <span className="up-good">{hostedOnline} online now</span>
                ) : (
                  <span className="up-good">{hostedThisWeek} active this week</span>
                )}
                {demoGames ? ` · ${demoThisWeek} demo/wk` : ""}
              </>
            )
          }
        />
        <Stat
          href="/admin/users"
          label="Players"
          value={users?.count ?? "–"}
          sub={
            users && (
              <>
                <span className="up-good">+{users.week}</span> this week · {linkedDevices.length} linked
              </>
            )
          }
        />
        <Stat href="#budget" label="AI Spend Today" value={budget ? `$${budget.usd.toFixed(2)}` : "–"}>
          {budget && (
            <div className="up-meter">
              <div style={{ width: `${budget.limit > 0 ? Math.min(100, (budget.usd / budget.limit) * 100) : 100}%` }} />
            </div>
          )}
        </Stat>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {local && (
          <Panel title="Content Queue" href="/admin/content" action="Open Queue" className="lg:order-1">
            {queue.length === 0 ? (
              <Empty>Nothing in the queue</Empty>
            ) : (
              <ul className="up-list">
                {queue.slice(0, 8).map(({ item, next }) => (
                  <li key={item.slug}>
                    <Link href="/admin/content">
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      <span className="up-small font-mono">{next ? `${next[0]} ${weekday(next[1])}` : ""}</span>
                      <Pill tone={item.status === "scheduled" ? "good" : item.status === "draft" ? "warn" : "plain"}>{item.status[0].toUpperCase() + item.status.slice(1)}</Pill>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
        <div className="grid content-start gap-4 lg:order-2">
          <Panel title="Latest Feedback" href="/admin/feedback">
            {!feedback ? (
              <Unavailable />
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 border-b px-5 py-2 text-xs" style={{ borderColor: "var(--up-line)" }}>
                  <span className="up-small">Avg rating</span>
                  <span className="font-mono font-medium">
                    {average}★ <span className="up-small font-normal">({rated.length} ratings)</span>
                  </span>
                </div>
                {notes.length === 0 ? (
                  <Empty>No feedback yet</Empty>
                ) : (
                  <ul className="up-list">
                    {notes.slice(0, 3).map((note) => (
                      <li key={note.id}>
                        <div className="!block">
                          <p className="up-small">
                            {note.rating !== undefined && <span className="mr-1.5 tracking-wider" style={{ color: "var(--up-warn)" }}>{"★".repeat(note.rating) + "☆".repeat(Math.max(0, 5 - note.rating))}</span>}
                            {note.context.plan ? formatSlugTitle(note.context.plan) : note.kind === "ending" ? "Ending" : "General"} · {ago(note.createdAt, now)}
                          </p>
                          <p className="mt-1 line-clamp-2">{note.message}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </Panel>

          <Panel id="budget" title="AI Budget Today">
            <div className="up-panel-body">{budget ? <AiBudget {...budget} /> : <p className="up-small">Unavailable</p>}</div>
          </Panel>
        </div>

        <Panel id="after-demo" title="After the Demo (30d)" className="lg:order-4 lg:col-span-2">
          {afterDemo && rawSteps ? <DemoSteps people={afterDemo} visitors={rawSteps.visitors} name={(id) => nameOf(demoUsers.get(id), id)} ago={(at) => ago(at, now)} /> : <Unavailable />}
        </Panel>

        <Panel
          id="desktop-app"
          title="Desktop App & Solo Play"
          href="/admin/playtesting"
          action="Open Playtesting"
          className={local ? "lg:order-3 lg:col-span-2" : "lg:order-1"}
        >
          <div className="grid grid-cols-2 gap-3 border-b px-5 py-3.5 sm:grid-cols-4" style={{ borderColor: "var(--up-line)" }}>
            <div>
              <p className="up-label !mb-0.5">GitHub Downloads</p>
              <p className="font-mono text-lg font-medium">{releaseDownloads ? releaseDownloads.totalDownloads : "–"}</p>
              <p className="up-small !text-xs">
                {releaseDownloads
                  ? `Mac ${releaseDownloads.byPlatform.mac} · Win ${releaseDownloads.byPlatform.windows} · Linux ${releaseDownloads.byPlatform.linux}`
                  : "Unavailable"}
              </p>
            </div>
            <div>
              <p className="up-label !mb-0.5">Installer Runs (30d)</p>
              <p className="font-mono text-lg font-medium">{desktopMetrics ? desktopMetrics.installTotal : "–"}</p>
              <p className="up-small !text-xs">
                {desktopMetrics ? `${desktopMetrics.installWeek} in last 7d` : "Unavailable"}
                {releaseDownloads?.latest ? ` · v${releaseDownloads.latest.version}` : ""}
              </p>
            </div>
            <div>
              <p className="up-label !mb-0.5">Update Pings (30d)</p>
              <p className="font-mono text-lg font-medium">{desktopMetrics ? desktopMetrics.versionChecksTotal : "–"}</p>
              <p className="up-small !text-xs">{desktopMetrics ? `${desktopMetrics.versionChecksWeek} in last 7d` : "Unavailable"}</p>
            </div>
            <div>
              <p className="up-label !mb-0.5">Linked &amp; Opted-In</p>
              <p className="font-mono text-lg font-medium">
                <Link href="/admin/adventures#linked-devices" className="up-link">
                  {linkedDevices.length}
                </Link>
                <span className="up-small font-normal"> / </span>
                <span>{optedInInstalls ? optedInInstalls.length : "–"}</span>
              </p>
              <p className="up-small !text-xs">
                {providerSummary || `${activeDevicesWeek} linked active/wk`}
              </p>
            </div>
          </div>

          {!soloRecent ? (
            <Unavailable />
          ) : soloRecent.length === 0 ? (
            <div className="up-panel-body">
              <Empty>No opted-in solo desktop sessions yet.</Empty>
            </div>
          ) : (
            <div className="up-table">
              <table>
                <thead>
                  <tr>
                    <th>Adventure</th>
                    <th>AI</th>
                    <th>Progress</th>
                    <th align="right">Last Played</th>
                  </tr>
                </thead>
                <tbody>
                  {soloRecent.map((session) => {
                    const status = (session.status in soloStatusTone ? session.status : "active") as keyof typeof soloStatusTone
                    return (
                      <tr key={session.sessionId}>
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link className="up-link font-medium" href={`/admin/playtesting/${encodeURIComponent(session.sessionId)}`}>
                              {formatSlugTitle(session.adventureId)}
                            </Link>
                            {session.hasTranscript && <Pill tone="accent">Transcript</Pill>}
                            {session.errorCount > 0 && (
                              <Pill tone="bad">
                                {session.errorCount} {session.errorCount === 1 ? "err" : "errs"}
                              </Pill>
                            )}
                          </div>
                          <div className="up-small !text-xs">
                            v{session.appVersion} · {session.os}/{session.arch}
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-xs">
                          <span>{session.provider}</span>
                          {session.model && <span className="up-small"> · {session.model}</span>}
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs">R{session.rounds}</span>
                            <Pill tone={soloStatusTone[status]}>{soloStatusLabel[status]}</Pill>
                          </div>
                        </td>
                        <td align="right" className="whitespace-nowrap">
                          {ago(session.lastEventAt, now)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Hosted Multiplayer Games" href="/admin/adventures" action="All Games" className="lg:order-4 lg:col-span-2">
          {!hostedShown ? (
            <Unavailable />
          ) : hostedShown.length === 0 ? (
            <div className="up-panel-body">
              <Empty>No multiplayer hosted games from other players yet.</Empty>
              <p className="up-small mt-2 text-center">
                Solo local desktop games run offline on the player&apos;s Mac/PC and appear in{" "}
                <Link href="/admin/playtesting" className="up-link">
                  Playtesting
                </Link>{" "}
                when opted in.
                {demoGames && demoGames.length > 0 && (
                  <>
                    {" "}
                    · {demoGames.length} browser demo {demoGames.length === 1 ? "game" : "games"} ({demoThisWeek} this week) ·{" "}
                    <Link href="/admin/adventures?view=demo" className="up-link">
                      View Browser Demo
                    </Link>
                  </>
                )}
              </p>
            </div>
          ) : (
            <>
              {hostedFacets.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-b px-5 py-2.5" style={{ borderColor: "var(--up-line)" }}>
                  <span className="up-label !mb-0 mr-1">Played by Adventure</span>
                  {hostedFacets.map((facet) => (
                    <Link key={facet.planId} href={`/admin/adventures?plan=${encodeURIComponent(facet.planId)}`} className="up-btn is-xs">
                      {facet.title}
                      <span className="ml-1 font-mono text-[11px] opacity-75">{facet.played}</span>
                    </Link>
                  ))}
                </div>
              )}
              <div className="up-table">
                <table>
                  <thead>
                    <tr>
                      <th>Adventure &amp; Scene</th>
                      <th>Host</th>
                      <th>Party</th>
                      <th>Progress</th>
                      <th align="right">Last Played</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hostedShown.map((item) => {
                      const { adventure, isOnline, lastActivityAt, humanPlayers, aiCompanions, jobInfo } = item
                      const status = adventure.status ?? "active"
                      const hostId = adventure.host?.userId ?? adventure.ownerId
                      const hostUser = hostUserMap.get(hostId)
                      return (
                        <tr key={adventure._id}>
                          <td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link className="up-link font-medium" href={`/admin/adventures/${adventure._id}`}>
                                {formatSlugTitle(adventure.planId)}
                              </Link>
                              {isOnline && <Pill tone="good">Online</Pill>}
                              {jobInfo && jobInfo.failed > 0 && (
                                <Pill tone="bad">
                                  {jobInfo.failed} {jobInfo.failed === 1 ? "error" : "errors"}
                                </Pill>
                              )}
                            </div>
                            {adventure.currentScene && <div className="up-small !text-xs">{adventure.currentScene}</div>}
                          </td>
                          <td className="whitespace-nowrap text-xs">{nameOf(hostUser, hostId)}</td>
                          <td className="whitespace-nowrap">
                            {humanPlayers}
                            {aiCompanions > 0 && <span className="up-small"> + {aiCompanions} AI</span>}
                          </td>
                          <td className="whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs">{adventure.rounds > 0 ? `R${adventure.rounds}` : "Lobby"}</span>
                              <Pill tone={statusTone[status]}>{statusLabel[status]}</Pill>
                            </div>
                          </td>
                          <td align="right" className="whitespace-nowrap">
                            {ago(lastActivityAt, now)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {demoGames && demoGames.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-2.5 text-xs" style={{ borderColor: "var(--up-line)" }}>
                  <span className="up-small">
                    Browser demo: {demoGames.length} {demoGames.length === 1 ? "game" : "games"} · {demoThisWeek} started this week
                  </span>
                  <Link href="/admin/adventures?view=demo" className="up-link font-medium">
                    View Browser Demo →
                  </Link>
                </div>
              )}
            </>
          )}
        </Panel>
      </div>
    </>
  )
}
