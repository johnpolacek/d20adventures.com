import { hostSeenOnline } from "@d20/gm-core/host/table"
import type { Doc } from "@/convex/_generated/dataModel"
import { formatSlugTitle } from "./adventure-summary"

export type AdminAdventureRow = Doc<"adventures"> & {
  rounds: number
  currentScene?: string
  turnMode?: "exploration" | "combat"
  hasPlayerReply?: boolean
  lastPlayedAt?: number
}

export type AdminHostJobRollup = {
  adventureId: string
  total: number
  failed: number
  running: number
  queued: number
  lastJobAt: number
  lastFailedAt?: number
  lastFailedKind?: string
  lastError?: string
}

export type AdminGamesView = "hosted-played" | "hosted-all" | "demo" | "all"
export type AdminGamesStatusFilter = "online" | "completed" | "errors"

export type EnrichedAdminGame = {
  adventure: AdminAdventureRow
  hosted: boolean
  isOnline: boolean
  isPlayed: boolean
  hostSeenAt?: number
  lastActivityAt: number
  humanPlayers: number
  aiCompanions: number
  pendingRequests: number
  jobInfo?: AdminHostJobRollup
}

export type AdventureFacet = {
  planId: string
  title: string
  total: number
  played: number
  completed: number
  online: number
  lastActivityAt: number
}

export function filterOutAdminGames<T extends Pick<Doc<"adventures">, "ownerId" | "host">>(
  adventures: T[],
  hiddenUserIds: ReadonlySet<string>
): T[] {
  return adventures.filter(
    (adventure) => !hiddenUserIds.has(adventure.ownerId) && (!adventure.host || !hiddenUserIds.has(adventure.host.userId))
  )
}

export function isPlayedGame(adventure: Pick<AdminAdventureRow, "rounds" | "status" | "hasPlayerReply" | "host">, isOnline: boolean): boolean {
  if (adventure.status === "completed") return true
  if (adventure.rounds > 1) return true
  if (adventure.hasPlayerReply === true) return true
  // Fallback when reading rows from a Convex deploy before `hasPlayerReply` existed.
  if (adventure.hasPlayerReply === undefined && adventure.rounds > 0) return true
  // A live host actively in Round 1 is worth surfacing in Played immediately.
  if (adventure.host && isOnline && adventure.rounds > 0) return true
  return false
}

export function enrichAdminGames(
  adventures: AdminAdventureRow[],
  options: {
    presenceMap: ReadonlyMap<string, number>
    jobsMap: ReadonlyMap<string, AdminHostJobRollup>
    now: number
  }
): EnrichedAdminGame[] {
  const { presenceMap, jobsMap, now } = options
  return adventures.map((adventure) => {
    const hosted = Boolean(adventure.host)
    const hostSeenAt = hosted ? (presenceMap.get(adventure._id) ?? adventure.host?.seenAt) : undefined
    const isOnline = hosted ? hostSeenOnline(hostSeenAt, now) : false
    const jobInfo = jobsMap.get(adventure._id)
    const isPlayed = isPlayedGame(adventure, isOnline)
    const lastActivityAt = Math.max(
      adventure.lastPlayedAt ?? 0,
      adventure.updatedAt ?? 0,
      adventure.startedAt ?? 0,
      adventure.createdAt ?? 0,
      jobInfo?.lastJobAt ?? 0
    )
    const players = adventure.players ?? []
    const aiCompanions = players.filter((p) => p.controlledBy === "ai").length
    const humanPlayers = players.length - aiCompanions
    const pendingRequests = (adventure.host?.requests ?? []).filter((r) => r.status === "pending").length

    return {
      adventure,
      hosted,
      isOnline,
      isPlayed,
      hostSeenAt,
      lastActivityAt,
      humanPlayers,
      aiCompanions,
      pendingRequests,
      jobInfo,
    }
  })
}

export function parseAdminGamesView(raw: string | undefined): AdminGamesView {
  if (raw === "hosted-all" || raw === "demo" || raw === "all" || raw === "hosted-played") return raw
  return "hosted-played"
}

export function parseAdminGamesStatus(raw: string | undefined): AdminGamesStatusFilter | undefined {
  if (raw === "online" || raw === "completed" || raw === "errors") return raw
  return undefined
}

export function filterByView(games: EnrichedAdminGame[], view: AdminGamesView): EnrichedAdminGame[] {
  switch (view) {
    case "hosted-played":
      return games.filter((g) => g.hosted && g.isPlayed)
    case "hosted-all":
      return games.filter((g) => g.hosted)
    case "demo":
      return games.filter((g) => !g.hosted)
    case "all":
      return games
  }
}

export function sortAdminGames(games: EnrichedAdminGame[], view: AdminGamesView): EnrichedAdminGame[] {
  const pinOnline = view === "hosted-played" || view === "hosted-all"
  return [...games].sort((a, b) => {
    if (pinOnline && a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1
    if (b.lastActivityAt !== a.lastActivityAt) return b.lastActivityAt - a.lastActivityAt
    return b.adventure.createdAt - a.adventure.createdAt
  })
}

export function applyGamesFilters(
  games: EnrichedAdminGame[],
  filters: {
    view: AdminGamesView
    plan?: string
    status?: AdminGamesStatusFilter
  }
): EnrichedAdminGame[] {
  let result = filterByView(games, filters.view)
  if (filters.plan) {
    result = result.filter((g) => g.adventure.planId === filters.plan)
  }
  if (filters.status === "online") {
    result = result.filter((g) => g.isOnline)
  } else if (filters.status === "completed") {
    result = result.filter((g) => g.adventure.status === "completed")
  } else if (filters.status === "errors") {
    result = result.filter((g) => (g.jobInfo?.failed ?? 0) > 0)
  }
  return sortAdminGames(result, filters.view)
}

export function buildAdventureFacets(games: EnrichedAdminGame[]): AdventureFacet[] {
  const byPlan = new Map<string, AdventureFacet>()
  for (const game of games) {
    const planId = game.adventure.planId
    let facet = byPlan.get(planId)
    if (!facet) {
      facet = {
        planId,
        title: formatSlugTitle(planId),
        total: 0,
        played: 0,
        completed: 0,
        online: 0,
        lastActivityAt: 0,
      }
      byPlan.set(planId, facet)
    }
    facet.total += 1
    if (game.isPlayed) facet.played += 1
    if (game.adventure.status === "completed") facet.completed += 1
    if (game.isOnline) facet.online += 1
    if (game.lastActivityAt > facet.lastActivityAt) facet.lastActivityAt = game.lastActivityAt
  }

  return Array.from(byPlan.values()).sort(
    (a, b) => b.played - a.played || b.total - a.total || b.lastActivityAt - a.lastActivityAt || a.title.localeCompare(b.title)
  )
}
