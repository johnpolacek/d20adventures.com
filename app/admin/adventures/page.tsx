import type { User } from "@clerk/nextjs/server"
import { clerkClient } from "@clerk/nextjs/server"
import { hostSeenOnline } from "@d20/gm-core/host/table"
import type { Metadata } from "next"
import Link from "next/link"
import type { CSSProperties } from "react"
import { getAllAdventuresAdmin } from "@/app/_actions/admin/get-all-adventures"
import { CopyEmailButton } from "@/components/admin/copy-email-button"
import { DeleteAdventureButton } from "@/components/admin/delete-adventure-button"
import { LedgerHead } from "@/components/layout/ledger-page"
import { api } from "@/convex/_generated/api"
import type { Doc } from "@/convex/_generated/dataModel"
import { getAdminUserIds, requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Games" }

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

export default async function AdminAdventuresPage() {
  const { isAdmin, userId: adminUserId } = await requireAdmin()
  if (!isAdmin) return <LedgerHead title="Access Denied" />

  const hiddenUserIds = getAdminUserIds()
  if (adminUserId) hiddenUserIds.add(adminUserId)

  const [allAdventures, hostSummary] = await Promise.all([
    getAllAdventuresAdmin(),
    convex.query(api.hosting.adminHostSummary, {}).catch(() => ({ devices: [], presence: [] })),
  ])

  const adventures: Array<Doc<"adventures"> & { rounds: number }> = allAdventures.filter(
    (adventure) => !hiddenUserIds.has(adventure.ownerId) && (!adventure.host || !hiddenUserIds.has(adventure.host.userId))
  )
  const devices = [...hostSummary.devices]
    .filter((device) => !hiddenUserIds.has(device.userId))
    .sort((a, b) => (b.lastSeenAt ?? b.createdAt) - (a.lastSeenAt ?? a.createdAt))

  const deviceMap = new Map(hostSummary.devices.map((device) => [device._id, device]))
  const presenceMap = new Map(hostSummary.presence.map((row) => [row.adventureId, row.seenAt]))
  const hostedCountByDevice = new Map<string, number>()
  for (const adventure of adventures) {
    if (!adventure.host) continue
    hostedCountByDevice.set(adventure.host.deviceId, (hostedCountByDevice.get(adventure.host.deviceId) ?? 0) + 1)
  }

  const allUserIds = [
    ...adventures.map((a) => a.ownerId),
    ...adventures.flatMap((a) => (a.host ? [a.host.userId] : [])),
    ...adventures.flatMap((a) => (a.players || []).map((p) => p.userId)),
    ...devices.map((d) => d.userId),
  ]
  const userMap = await fetchUsersById(allUserIds)

  const now = Date.now()
  const hostedGames = adventures.filter((a) => Boolean(a.host))
  const subtitleParts = [
    `${adventures.length} ${adventures.length === 1 ? "game" : "games"}, newest first`,
    hostedGames.length > 0 ? `${hostedGames.length} hosted` : null,
    devices.length > 0 ? `${devices.length} linked desktop ${devices.length === 1 ? "app" : "apps"}` : null,
    "test games hidden",
  ].filter(Boolean)

  return (
    <>
      <LedgerHead title="Games" subtitle={subtitleParts.join(" · ")} />

      <div className="grid gap-4">
        <section className="up-panel">
          {adventures.length === 0 ? (
            <p className="up-empty">No games from other players yet.</p>
          ) : (
            <div className="up-table">
              <table>
                <thead>
                  <tr>
                    <th>Game</th>
                    <th>Rounds</th>
                    <th>Owner / Host</th>
                    <th>Players</th>
                    <th>Created</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {adventures.map((adventure, index) => {
                    const owner = userMap.get(adventure.ownerId)
                    const hostDevice = adventure.host ? deviceMap.get(adventure.host.deviceId) : undefined
                    const hostSeenAt = adventure.host ? (presenceMap.get(adventure._id) ?? adventure.host.seenAt) : undefined
                    const isOnline = adventure.host ? hostSeenOnline(hostSeenAt, now) : false

                    const players = (adventure.players || []).map((p) => {
                      const playerUser = userMap.get(p.userId)
                      return {
                        userId: p.userId,
                        aiControlled: p.controlledBy === "ai",
                        name: nameOf(playerUser, p.userId),
                        email: emailOf(playerUser) ?? p.userId,
                      }
                    })
                    return (
                      <tr key={adventure._id} className={index < 40 ? "enter-fade" : undefined} style={{ "--i": Math.min(index, 8) } as CSSProperties}>
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link className="up-link font-medium" href={`/admin/adventures/${adventure._id}`}>
                              {adventure.title}
                            </Link>
                            {adventure.host && <span className="up-pill">Hosted</span>}
                            {isOnline && <span className="up-pill is-good">Host Online</span>}
                            {(adventure.runType ?? "campaign") === "practice" && <span className="up-pill is-warn">Practice</span>}
                          </div>
                          <div className="up-small font-mono !text-xs">{adventure._id}</div>
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs" style={{ color: adventure.rounds > 0 ? "var(--up-strong)" : "var(--up-faint)" }}>
                              {adventure.rounds > 0 ? adventure.rounds : "—"}
                            </span>
                            {adventure.status === "completed" && <span className="up-pill is-good">Completed</span>}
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
                          {players.length === 0 ? (
                            <span className="up-small">No players</span>
                          ) : (
                            <ul className="space-y-1">
                              {players.map((p, playerIndex) => (
                                <li key={`${p.userId}-${playerIndex}`} className="text-xs">
                                  {p.aiControlled ? <span className="up-small !text-xs">AI Companion</span> : <span title={p.email}>{p.name}</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="whitespace-nowrap" title={formatTimestamp(adventure.createdAt)}>
                          {new Date(adventure.createdAt).toLocaleDateString()}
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

        <section className="up-panel">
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
                    <th>Hosted Games</th>
                    <th>Linked</th>
                    <th align="right">Last Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((device, index) => {
                    const user = userMap.get(device.userId)
                    const hostedCount = hostedCountByDevice.get(device._id) ?? 0
                    const seenAt = device.lastSeenAt ?? device.createdAt
                    return (
                      <tr key={device._id} className={index < 40 ? "enter-fade" : undefined} style={{ "--i": Math.min(index, 8) } as CSSProperties}>
                        <td>
                          <AccountIdentity user={user} fallbackId={device.userId} />
                        </td>
                        <td className="whitespace-nowrap font-mono text-xs">{device.name}</td>
                        <td>{hostedCount}</td>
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
