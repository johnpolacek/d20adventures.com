import { timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { purgeDemoSteps } from "@/lib/demo-next/purge"
import { purgeExpiredPlaytesting } from "@/lib/playtesting/purge"

export const maxDuration = 60

// Vercel Cron calls this once a day with `Authorization: Bearer $CRON_SECRET`. Without that env var it refuses everyone.
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(request.headers.get("authorization") ?? "")
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const deletedDemoSteps = await purgeDemoSteps()
    return NextResponse.json({ ok: true, deletedDemoSteps, ...(await purgeExpiredPlaytesting(10)) })
  } catch (error) {
    console.error("[cron/playtesting-purge] failed", error)
    return NextResponse.json({ error: "Retention purge failed." }, { status: 500 })
  }
}
