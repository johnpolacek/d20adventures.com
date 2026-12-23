import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { pictureAt } from "@/lib/images"
import { loadAdventurePlanForRuntime } from "@/lib/wiki-adventures/plan-view"

export type HostProfileRecord = {
  handle: string
  displayName: string
  bio?: string
  schedule?: string
  heroPolicy?: string
  voicePolicy?: string
  updatedAt: number
}

export type PublicHostCampaign = {
  settingId: string
  planId: string
  title: string
  status: string
  runs: number
  playerCount: number
  updatedAt: number
  imageUrl?: string
  teaser?: string
  href: string
}

export type PublicHostPageData = {
  profile: Omit<HostProfileRecord, "updatedAt">
  sessionsHosted: number
  live: {
    adventureId: string
    settingId: string
    planId: string
    title: string
    status: "waitingForPlayers" | "active"
    round: number
    openSeats: number
    seatedHeroes: { id: string; name: string; isHost: boolean }[]
    invitePath: string
    imageUrl?: string
    teaser?: string
  } | null
  campaigns: PublicHostCampaign[]
}

export const hostPageUrl = (origin: string, handle: string) => `${origin}/@${handle}`

export async function getHostProfileByUserId(userId: string): Promise<HostProfileRecord | null> {
  return convex.query(api.hostProfiles.getByUserId, {
    secret: serverSecret(),
    userId,
  })
}

export async function upsertHostProfile(input: {
  userId: string
  handle: string
  displayName: string
  bio?: string
  schedule?: string
  heroPolicy?: string
  voicePolicy?: string
}) {
  return convex.mutation(api.hostProfiles.upsert, {
    secret: serverSecret(),
    ...input,
  })
}

async function resolvePlanVisual(settingId: string, planId: string, width: number): Promise<{ imageUrl?: string; teaser?: string }> {
  try {
    const plan = await loadAdventurePlanForRuntime(settingId, planId)
    if (!plan || typeof plan !== "object") return {}
    const rawImage = "image" in plan && typeof plan.image === "string" ? plan.image : undefined
    const rawDesc =
      "teaser" in plan && typeof plan.teaser === "string"
        ? plan.teaser
        : "description" in plan && typeof plan.description === "string"
          ? plan.description
          : undefined
    return {
      imageUrl: rawImage ? pictureAt(rawImage, width) : undefined,
      teaser: rawDesc?.trim() || undefined,
    }
  } catch {
    return {}
  }
}

export async function getPublicHostPage(handle: string): Promise<PublicHostPageData | null> {
  const data = await convex.query(api.hostProfiles.getPublicByHandle, {
    secret: serverSecret(),
    handle,
  })
  if (!data) return null

  const visualCache = new Map<string, Promise<{ imageUrl?: string; teaser?: string }>>()
  const visualFor = (settingId: string, planId: string, width: number) => {
    const key = `${settingId}:${planId}:${width}`
    let pending = visualCache.get(key)
    if (!pending) {
      pending = resolvePlanVisual(settingId, planId, width)
      visualCache.set(key, pending)
    }
    return pending
  }

  const liveVisual = data.live ? await visualFor(data.live.settingId, data.live.planId, 1280) : null
  const campaigns: PublicHostCampaign[] = await Promise.all(
    data.campaigns.map(async (c) => {
      const visual = await visualFor(c.settingId, c.planId, 480)
      return {
        ...c,
        imageUrl: visual.imageUrl,
        teaser: visual.teaser,
        href: `/settings/${c.settingId}/${c.planId}`,
      }
    })
  )

  return {
    profile: data.profile,
    sessionsHosted: data.sessionsHosted,
    live: data.live
      ? {
          ...data.live,
          imageUrl: liveVisual?.imageUrl,
          teaser: liveVisual?.teaser,
        }
      : null,
    campaigns,
  }
}
