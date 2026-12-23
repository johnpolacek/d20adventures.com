import type { User } from "@clerk/nextjs/server"
import { clerkClient } from "@clerk/nextjs/server"
import type { Metadata } from "next"
import Link from "next/link"
import type { CSSProperties } from "react"
import { getAllAdventuresAdmin } from "@/app/_actions/admin/get-all-adventures"
import { CopyEmailButton } from "@/components/admin/copy-email-button"
import { DeleteAdventureButton } from "@/components/admin/delete-adventure-button"
import { LedgerHead } from "@/components/layout/ledger-page"
import { api } from "@/convex/_generated/api"
import { formatSlugTitle } from "@/lib/admin/adventure-summary"
import {
  type AdminAdventureRow,
  type AdminGamesStatusFilter,
  type AdminGamesView,
  type AdminHostJobRollup,
  applyGamesFilters,
  buildAdventureFacets,
  enrichAdminGames,
  filterByView,
  filterOutAdminGames,
  parseAdminGamesStatus,
  parseAdminGamesView,
} from "@/lib/admin/hosted-games"
import { getAdminUserIds, requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Games" }

const WEEK_MS = 7 * 86_400_000

const emailOf = (user: User | undefined) => user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress

// A person by name, else by username, email, or id, since a Clerk account may have no name.
const nameOf = (user: User | undefined, fallbackId: string) =>
  user ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || emailOf(user) || user.id : fallbackId

function AccountIdentity({ user, fallbackId }: { user: User | undefined; fallbackId: string }) {
  const primaryName = nameOf(user, fallbackId)
  const email = emailOf(user)
  const username = user?.username && user.username !== primaryName ? `@${user.username}` : null
  const showEmailSubline = Boolean(email && email !== primaryName)

  return (
    <>
      <div className="inline-flex items-center gap-1 whitespace-nowrap">
        <span>{primaryName}</span>
        {email && email === primaryName && <CopyEmailButton email={email} />}
      </div>
      {(showEmailSubline || username) && (
        <div className="up-small flex flex-wrap items-center gap-1 !text-xs">
          {showEmailSubline && email && (
            <span className="inline-flex items-center gap-1">
              <span>{email}</span>
              <CopyEmailButton email={email} />
            </span>
          )}
          {showEmailSubline && username && <span>·</span>}
          {username && <span>{username}</span>}
        </div>
      )}
    </>
  )
}

const ago = (ms: number, now: number) => {
  const minutes = Math.round((now - ms) / 60000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

const formatTimestamp = (ms: number) => new Date(ms).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Chicago" })

const formatShortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" })

function param(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0]?.trim() || undefined
  return value?.trim() || undefined
}

function buildGamesHref(params: { view?: AdminGamesView; plan?: string; status?: AdminGamesStatusFilter }) {
  const qs = new URLSearchParams()
  if (params.view && params.view !== "hosted-played") qs.set("view", params.view)
  if (params.plan) qs.set("plan", params.plan)
  if (params.status) qs.set("status", params.status)
  const str = qs.toString()
  return str ? `/admin/adventures?${str}` : "/admin/adventures"
}

async function fetchUsersById(userIds: string[]): Promise<Map<string, User>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)))
  if (unique.length === 0) return new Map()
  const client = await clerkClient()
  const map = new Map<string, User>()
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100)
    const { data } = await client.users.getUserList({ userId: chunk, limit: 100 }).catch(() => ({ data: [] as User[] }))
    for (const user of data) map.set(user.id, user)
  }
  return map
}

export default async function AdminAdventuresPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { isAdmin, userId: adminUserId } = await requireAdmin()
  if (!isAdmin) return <LedgerHead title="Access Denied" />

  const sp = await props.searchParams
  const view = parseAdminGamesView(param(sp.view))
  const planFilter = param(sp.plan)
  const statusFilter = parseAdminGamesStatus(param(sp.status))

  const hiddenUserIds = getAdminUserIds()
  if (adminUserId) hiddenUserIds.add(adminUserId)

  const [allAdventures, hostSummary] = await Promise.all([
    getAllAdventuresAdmin(),
    convex.query(api.hosting.adminHostSummary, {}).catch(() => ({ devices: [], presence: [], jobs: [] })),
  ])

  const adventures = filterOutAdminGames(allAdventures as AdminAdventureRow[], hiddenUserIds)
  const devices = [...hostSummary.devices]
    .filter((device) => !hiddenUserIds.has(device.userId))
    .sort((a, b) => (b.lastSeenAt ?? b.createdAt) - (a.lastSeenAt ?? a.createdAt))

  const deviceMap = new Map(hostSummary.devices.map((device) => [device._id, device]))
  const presenceMap = new Map(hostSummary.presence.map((row) => [row.adventureId, row.seenAt]))
  const jobsMap = new Map<string, AdminHostJobRollup>((hostSummary.jobs ?? []).map((row) => [row.adventureId, row]))

  const now = Date.now()
  const enriched = enrichAdminGames(adventures, { presenceMap, jobsMap, now })

  const hostedAll = filterByView(enriched, "hosted-all")
  const hostedPlayed = filterByView(enriched, "hosted-played")
  const demoGames = filterByView(enriched, "demo")
  const demoPlayed = demoGames.filter((g) => g.isPlayed)
  const hostedOnlineCount = hostedAll.filter((g) => g.isOnline).length
  const hostedCompletedCount = hostedPlayed.filter((g) => g.adventure.status === "completed").length
  const hostedWithErrorsCount = hostedAll.filter((g) => (g.jobInfo?.failed ?? 0) > 0).length
  const activeDevicesWeek = devices.filter((d) => (d.lastSeenAt ?? d.createdAt) > now - WEEK_MS).length

  const tabPool = filterByView(enriched, view)
  const adventureFacets = buildAdventureFacets(tabPool)
  const hostedFacets = buildAdventureFacets(hostedPlayed)
  const visibleGames = applyGamesFilters(enriched, { view, plan: planFilter, status: statusFilter })

  const hostedPlayedByDevice = new Map<string, number>()
  const hostedTotalByDevice = new Map<string, number>()
  for (const game of hostedAll) {
    if (!game.adventure.host) continue
    const devId = game.adventure.host.deviceId
    hostedTotalByDevice.set(devId, (hostedTotalByDevice.get(devId) ?? 0) + 1)
    if (game.isPlayed) hostedPlayedByDevice.set(devId, (hostedPlayedByDevice.get(devId) ?? 0) + 1)
  }

  const allUserIds = [
    ...visibleGames.map((g) => g.adventure.ownerId),
    ...visibleGames.flatMap((g) => (g.adventure.host ? [g.adventure.host.userId] : [])),
    ...visibleGames.flatMap((g) => (g.adventure.players || []).map((p) => p.userId)),
    ...devices.map((d) => d.userId),
  ]
  const userMap = await fetchUsersById(allUserIds)

  const subtitleParts = [
    `${hostedPlayed.length} hosted played`,
    hostedOnlineCount > 0 ? `${hostedOnlineCount} online now` : null,
    `${demoGames.length} browser demo`,
    devices.length > 0 ? `${devices.length} linked desktop ${devices.length === 1 ? "app" : "apps"}` : null,
    "test games hidden",
  ].filter(Boolean)

  const viewTabs: Array<{ key: AdminGamesView; label: string; count: number }> = [
    { key: "hosted-played", label: "Hosted · Played", count: hostedPlayed.length },
    { key: "hosted-all", label: "Hosted · All", count: hostedAll.length },
    { key: "demo", label: "Browser Demo", count: demoGames.length },
    { key: "all", label: "All Games", count: enriched.length },
  ]

  const hasSubFilters = Boolean(planFilter || statusFilter)

  return (
    <>
      <LedgerHead title="Games" subtitle={subtitleParts.join(" · ")} />

      <div className="up-stats">
        <Link href={buildGamesHref({ view: "hosted-played" })} className="up-stat">
          <p className="up-label">Hosted Played</p>
          <p className="up-stat-value">{hostedPlayed.length}</p>
          <p className="up-stat-sub">
            {hostedOnlineCount > 0 ? <span className="up-good">{hostedOnlineCount} online now</span> : `${hostedCompletedCount} completed`}
            {hostedAll.length > hostedPlayed.length ? ` · ${hostedAll.length} total` : ""}
          </p>
        </Link>
        <Link href={buildGamesHref({ view: "hosted-played", plan: hostedFacets[0]?.planId })} className="up-stat">
          <p className="up-label">Hosted Adventures</p>
          <p className="up-stat-value">{hostedFacets.length}</p>
          <p className="up-stat-sub truncate">
            {hostedFacets.length > 0
              ? hostedFacets
                  .slice(0, 2)
                  .map((f) => `${f.title} (${f.played})`)
                  .join(" · ")
              : "No played hosted adventures yet"}
          </p>
        </Link>
        <Link href={buildGamesHref({ view: "demo" })} className="up-stat">
          <p className="up-label">Browser Demo</p>
          <p className="up-stat-value">{demoGames.length}</p>
          <p className="up-stat-sub">
            {demoPlayed.length} played · {demoGames.filter((g) => g.adventure.status === "completed").length} completed
          </p>
        </Link>
        <a href="#linked-devices" className="up-stat">
          <p className="up-label">Linked Desktop Apps</p>
          <p className="up-stat-value">{devices.length}</p>
          <p className="up-stat-sub">
            {activeDevicesWeek > 0 ? <span className="up-good">{activeDevicesWeek} active this week</span> : "None active this week"}
          </p>
        </a>
      </div>

      <div className="up-panel up-panel-body mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Game source">
            {viewTabs.map((tab) => (
              <Link
                key={tab.key}
                role="tab"
                aria-selected={view === tab.key}
                href={buildGamesHref({ view: tab.key })}
                className={`up-btn is-xs ${view === tab.key ? "is-primary" : ""}`}
              >
                {tab.label}
                <span className="ml-1 font-mono text-[11px] opacity-75">{tab.count}</span>
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(view === "hosted-played" || view === "hosted-all" || view === "all") && (
              <>
                <Link
                  href={buildGamesHref({ view, plan: planFilter, status: statusFilter === "online" ? undefined : "online" })}
                  className={`up-btn is-xs ${statusFilter === "online" ? "is-primary" : ""}`}
                >
                  Online{hostedOnlineCount > 0 ? ` (${hostedOnlineCount})` : ""}
                </Link>
                <Link
                  href={buildGamesHref({ view, plan: planFilter, status: statusFilter === "errors" ? undefined : "errors" })}
                  className={`up-btn is-xs ${statusFilter === "errors" ? "is-primary" : ""}`}
                >
                  GM Errors{hostedWithErrorsCount > 0 ? ` (${hostedWithErrorsCount})` : ""}
                </Link>
              </>
            )}
            <Link
              href={buildGamesHref({ view, plan: planFilter, status: statusFilter === "completed" ? undefined : "completed" })}
              className={`up-btn is-xs ${statusFilter === "completed" ? "is-primary" : ""}`}
            >
              Completed
            </Link>
            {hasSubFilters && (
              <Link href={buildGamesHref({ view })} className="up-btn is-xs is-ghost">
                Clear
              </Link>
            )}
          </div>
        </div>

        {adventureFacets.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5" style={{ borderColor: "var(--up-line)" }}>
            <span className="up-label !mb-0 mr-1">Adventure</span>
            <Link
              href={buildGamesHref({ view, status: statusFilter })}
              className={`up-btn is-xs ${!planFilter ? "is-primary" : ""}`}
            >
              All
            </Link>
            {adventureFacets.map((facet) => (
              <Link
                key={facet.planId}
                href={buildGamesHref({ view, plan: planFilter === facet.planId ? undefined : facet.planId, status: statusFilter })}
                className={`up-btn is-xs ${planFilter === facet.planId ? "is-primary" : ""}`}
              >
                {facet.title}
                <span className="ml-1 font-mono text-[11px] opacity-75">{facet.total}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4">
        <section className="up-panel">
          {visibleGames.length === 0 ? (
            <div className="up-panel-body text-center">
              <p className="up-empty !p-0">
                {view === "hosted-played" && !hasSubFilters
                  ? "No hosted games with player turns yet."
                  : "No games match the current filters."}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {hasSubFilters && (
                  <Link href={buildGamesHref({ view })} className="up-btn is-xs">
                    Clear filters
                  </Link>
                )}
                {view === "hosted-played" && hostedAll.length > 0 && (
                  <Link href={buildGamesHref({ view: "hosted-all" })} className="up-btn is-xs">
                    View all {hostedAll.length} hosted {hostedAll.length === 1 ? "game" : "games"}
                  </Link>
                )}
                {view !== "demo" && demoGames.length > 0 && (
                  <Link href={buildGamesHref({ view: "demo" })} className="up-btn is-xs">
                    View {demoGames.length} browser demo {demoGames.length === 1 ? "game" : "games"}
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="up-table">
              <table>
                <thead>
                  <tr>
                    <th>Adventure &amp; Scene</th>
                    <th>Progress</th>
                    <th>Host / Owner</th>
                    <th>Party</th>
                    <th>Last Played</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visibleGames.map((item, index) => {
                    const { adventure, hosted, isOnline, hostSeenAt, lastActivityAt, aiCompanions, pendingRequests, jobInfo } = item
                    const owner = userMap.get(adventure.ownerId)
                    const hostDevice = adventure.host ? deviceMap.get(adventure.host.deviceId) : undefined
                    const planTitle = formatSlugTitle(adventure.planId)
                    const customTitle = adventure.title && adventure.title.toLowerCase() !== planTitle.toLowerCase() ? adventure.title : null
                    const isCampaignChain = Boolean(adventure.host?.previousAdventureId || adventure.host?.nextAdventureId)
                    const openSeats = adventure.host?.open ?? 0

                    const humanPlayersList = (adventure.players || [])
                      .filter((p) => p.controlledBy !== "ai")
                      .map((p) => {
                        const playerUser = userMap.get(p.userId)
                        return {
                          userId: p.userId,
                          name: nameOf(playerUser, p.userId),
                          email: emailOf(playerUser) ?? p.userId,
                        }
                      })

                    return (
                      <tr key={adventure._id} className={index < 40 ? "enter-fade" : undefined} style={{ "--i": Math.min(index, 8) } as CSSProperties}>
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link className="up-link font-medium" href={`/admin/adventures/${adventure._id}`}>
                              {customTitle ?? planTitle}
                            </Link>
                            {customTitle && <span className="up-tag">{planTitle}</span>}
                            {view === "all" && hosted && <span className="up-pill">Hosted</span>}
                            {isOnline && <span className="up-pill is-good">Host Online</span>}
                            {isCampaignChain && <span className="up-tag is-accent">Campaign</span>}
                            {(adventure.runType ?? "campaign") === "practice" && <span className="up-pill is-warn">Practice</span>}
                            {jobInfo && jobInfo.failed > 0 && (
                              <span
                                className="up-pill is-bad"
                                title={jobInfo.lastError ? `${jobInfo.lastFailedKind ?? "GM"} error: ${jobInfo.lastError}` : undefined}
                              >
                                {jobInfo.failed} GM {jobInfo.failed === 1 ? "error" : "errors"}
                              </span>
                            )}
                          </div>
                          <div className="up-small mt-0.5 flex flex-wrap items-center gap-1.5 !text-xs">
                            {adventure.currentScene ? (
                              <>
                                <span>{adventure.currentScene}</span>
                                {adventure.turnMode === "combat" && <span className="up-tag is-bad">Combat</span>}
                              </>
                            ) : adventure.status === "waitingForPlayers" ? (
                              <span>Waiting in lobby</span>
                            ) : (
                              <span className="font-mono">{adventure._id}</span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs" style={{ color: adventure.rounds > 0 ? "var(--up-strong)" : "var(--up-faint)" }}>
                              {adventure.rounds > 0 ? `R${adventure.rounds}` : "Lobby"}
                            </span>
                            {adventure.status === "completed" && <span className="up-pill is-good">Completed</span>}
                            {adventure.status !== "completed" && adventure.rounds === 1 && adventure.hasPlayerReply === false && (
                              <span className="up-tag">Opening</span>
                            )}
                            {pendingRequests > 0 && (
                              <span className="up-tag is-warn">
                                {pendingRequests} join {pendingRequests === 1 ? "req" : "reqs"}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <AccountIdentity user={owner} fallbackId={adventure.ownerId} />
                          {adventure.host && (
                            <div className="up-small !text-xs" title={hostSeenAt ? formatTimestamp(hostSeenAt) : undefined}>
                              {hostDevice?.name ?? "Desktop app"}
                              {hostSeenAt ? ` · ${isOnline ? "online now" : `seen ${ago(hostSeenAt, now)}`}` : ""}
                            </div>
                          )}
                        </td>
                        <td>
                          {humanPlayersList.length === 0 && aiCompanions === 0 ? (
                            <span className="up-small">No players</span>
                          ) : (
                            <div className="space-y-0.5">
                              {humanPlayersList.length > 0 && (
                                <ul className="space-y-0.5">
                                  {humanPlayersList.map((p, playerIndex) => (
                                    <li key={`${p.userId}-${playerIndex}`} className="text-xs">
                                      <span title={p.email}>{p.name}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {(aiCompanions > 0 || (hosted && openSeats > 0 && adventure.status !== "completed")) && (
                                <div className="up-small !text-xs">
                                  {[
                                    aiCompanions > 0 ? `+${aiCompanions} AI` : null,
                                    hosted && openSeats > 0 && adventure.status !== "completed" ? `${openSeats} open` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap">
                          <div title={formatTimestamp(lastActivityAt)}>{ago(lastActivityAt, now)}</div>
                          <div className="up-small !text-xs" title={formatTimestamp(adventure.createdAt)}>
                            Started {formatShortDate(adventure.createdAt)}
                          </div>
                        </td>
                        <td align="right">
                          <div className="flex items-center justify-end gap-2">
                            <Link className="up-btn is-xs" href={`/admin/adventures/${adventure._id}`}>
                              Read Summary
                            </Link>
                            <DeleteAdventureButton adventureId={adventure._id} title={adventure.title} />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section id="linked-devices" className="up-panel scroll-mt-20">
          <div className="up-panel-head">
            <h2>Linked Desktop Apps</h2>
            <span className="up-small">{devices.length === 0 ? "None" : `${devices.length} active`}</span>
          </div>
          {devices.length === 0 ? (
            <p className="up-empty">No other players have linked the desktop app yet.</p>
          ) : (
            <div className="up-table">
              <table>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Device</th>
                    <th>Hosted Played</th>
                    <th>Linked</th>
                    <th align="right">Last Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((device, index) => {
                    const user = userMap.get(device.userId)
                    const playedCount = hostedPlayedByDevice.get(device._id) ?? 0
                    const totalCount = hostedTotalByDevice.get(device._id) ?? 0
                    const seenAt = device.lastSeenAt ?? device.createdAt
                    return (
                      <tr key={device._id} className={index < 40 ? "enter-fade" : undefined} style={{ "--i": Math.min(index, 8) } as CSSProperties}>
                        <td>
                          <AccountIdentity user={user} fallbackId={device.userId} />
                        </td>
                        <td className="whitespace-nowrap font-mono text-xs">{device.name}</td>
                        <td className="whitespace-nowrap">
                          <span>{playedCount}</span>
                          {totalCount > playedCount && <span className="up-small"> / {totalCount} total</span>}
                        </td>
                        <td className="whitespace-nowrap" title={formatTimestamp(device.createdAt)}>
                          {new Date(device.createdAt).toLocaleDateString()}
                        </td>
                        <td align="right" className="whitespace-nowrap" title={formatTimestamp(seenAt)}>
                          {ago(seenAt, now)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
