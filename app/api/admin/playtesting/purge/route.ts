import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { deletePlaytestTranscriptKeys } from "@/lib/playtesting/s3"

export const maxDuration = 30

export async function POST() {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const result = await convex.mutation(api.playtesting.purgeExpiredData, { limit: 300 })
    const s3 = await deletePlaytestTranscriptKeys(result.expiredTranscriptKeys)
    return NextResponse.json({
      ok: true,
      deletedEvents: result.deletedEvents,
      deletedErrors: result.deletedErrors,
      deletedSessions: result.deletedSessions,
      clearedTranscriptRefs: result.clearedTranscriptRefs,
      deletedTranscripts: s3.deleted,
    })
  } catch (error) {
    console.error("[admin/playtesting/purge] failed", error)
    return NextResponse.json({ error: "Retention purge failed." }, { status: 500 })
  }
}
