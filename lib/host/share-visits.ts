import { headers } from "next/headers"
import { after } from "next/server"
import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { isBotUserAgent, referrerHost, type ShareLinkKind } from "./share-visits-helpers"

export { isBotUserAgent, referrerHost, type ShareLinkKind }

export type ShareLinkVisitInput = {
  kind: ShareLinkKind
  target: string
  planId?: string
  hostUserId?: string
  viewerUserId?: string | null
  seat?: string
}

/**
 * Records a non-blocking, zero-PII daily aggregate visit to a share link (/@<handle> or hosted invite link).
 * Skips bots/crawlers/link-unfurlers and never throws or blocks page rendering.
 */
export async function trackShareLinkVisit(input: ShareLinkVisitInput): Promise<void> {
  const hdrs = await headers().catch(() => null)
  const ua = hdrs?.get("user-agent") ?? null
  if (isBotUserAgent(ua)) return

  const referrer = referrerHost(hdrs?.get("referer"))
  const day = new Date().toISOString().slice(0, 10)
  const signedIn = Boolean(input.viewerUserId)
  const isGuest = Boolean(input.viewerUserId && input.hostUserId && input.viewerUserId !== input.hostUserId)

  after(async () => {
    try {
      await convex.mutation(api.hostProfiles.recordShareLinkVisit, {
        secret: serverSecret(),
        day,
        kind: input.kind,
        target: input.target,
        ...(input.planId ? { planId: input.planId } : {}),
        ...(input.hostUserId ? { hostUserId: input.hostUserId } : {}),
        ...(input.seat ? { seat: input.seat } : {}),
        signedIn,
        isGuest,
        ...(referrer ? { referrer } : {}),
      })
    } catch {
      // Best-effort telemetry; never break page loads.
    }
  })
}
