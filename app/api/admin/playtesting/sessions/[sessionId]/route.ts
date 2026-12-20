import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { deletePlaytestTranscriptKeys } from "@/lib/playtesting/s3"

export const maxDuration = 30

export async function DELETE(_request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { sessionId } = await context.params
  if (!sessionId) return NextResponse.json({ error: "Missing session id." }, { status: 400 })

  try {
    const result = await convex.mutation(api.playtesting.deleteSessionAdmin, { sessionId })
    if (result.transcriptKey) {
      await deletePlaytestTranscriptKeys([result.transcriptKey])
    }
    return NextResponse.json({ ok: true, deleted: result.deleted })
  } catch (error) {
    console.error("[admin/playtesting/session] delete failed", error)
    return NextResponse.json({ error: "Could not delete session." }, { status: 500 })
  }
}
