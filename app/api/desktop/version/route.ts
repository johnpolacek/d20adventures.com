import { NextRequest, NextResponse } from "next/server"
import { api, convex } from "@/lib/convex/server"
import { getLatestDesktopRelease } from "@/lib/desktop/releases"

export const maxDuration = 15

const ALLOWED_PLATFORMS = new Set(["darwin", "win32", "linux"])
const STRICT_SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10)
}

export async function GET(request: NextRequest) {
  const rawPlatform = request.nextUrl.searchParams.get("platform")?.trim().toLowerCase() ?? ""
  const platform = ALLOWED_PLATFORMS.has(rawPlatform) ? rawPlatform : "unknown"
  const rawCurrent = request.nextUrl.searchParams.get("current")?.trim() ?? ""
  const version = STRICT_SEMVER.test(rawCurrent) ? rawCurrent : undefined

  const [latest] = await Promise.all([
    getLatestDesktopRelease(),
    // Anonymous daily aggregate counter only (zero PII, zero IP storage). Never blocks update checks.
    convex
      .mutation(api.playtesting.recordDesktopMetric, {
        day: utcDay(),
        kind: "version_check",
        platform,
        ...(version ? { version } : {}),
      })
      .catch(() => null),
  ])

  if (!latest) {
    return NextResponse.json({ error: "Latest desktop release unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } })
  }

  return NextResponse.json(latest, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  })
}
