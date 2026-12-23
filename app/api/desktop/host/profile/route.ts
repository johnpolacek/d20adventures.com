import { NextResponse } from "next/server"
import { deviceFromRequest } from "@/lib/desktop/server"
import { getHostProfileByUserId, hostPageUrl, upsertHostProfile } from "@/lib/host/profile"
import { hostErrorResponse, siteOrigin } from "@/lib/host/server"

/** Read the host's public @handle profile for the linked desktop device. */
export async function GET(request: Request) {
  const { device, error } = await deviceFromRequest(request)
  if (error) return error
  const profile = await getHostProfileByUserId(device.userId).catch(() => null)
  const origin = siteOrigin(request)
  return NextResponse.json({
    profile,
    hostUrl: profile?.handle ? hostPageUrl(origin, profile.handle) : undefined,
  })
}

/** Claim or update the host's public @handle profile from the desktop app. */
export async function POST(request: Request) {
  const { device, error } = await deviceFromRequest(request)
  if (error) return error
  try {
    const body = (await request.json()) as {
      handle?: unknown
      displayName?: unknown
      bio?: unknown
      schedule?: unknown
      heroPolicy?: unknown
      voicePolicy?: unknown
    }
    if (typeof body.handle !== "string" || typeof body.displayName !== "string") {
      return NextResponse.json({ error: "Enter a handle and display name." }, { status: 400 })
    }
    const result = await upsertHostProfile({
      userId: device.userId,
      handle: body.handle,
      displayName: body.displayName,
      bio: typeof body.bio === "string" ? body.bio : undefined,
      schedule: typeof body.schedule === "string" ? body.schedule : undefined,
      heroPolicy: typeof body.heroPolicy === "string" ? body.heroPolicy : undefined,
      voicePolicy: typeof body.voicePolicy === "string" ? body.voicePolicy : undefined,
    })
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }
    return NextResponse.json({
      profile: result.profile,
      hostUrl: hostPageUrl(siteOrigin(request), result.profile.handle),
    })
  } catch (e) {
    return hostErrorResponse(e)
  }
}
