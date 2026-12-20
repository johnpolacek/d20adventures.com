import {
  sanitizeTranscriptForRegression,
  transcriptToBenchEntries,
  transcriptToSampledRounds,
} from "@d20/gm-core/telemetry"
import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { readPlaytestTranscript } from "@/lib/playtesting/s3"

export const maxDuration = 30

export async function GET(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { sessionId } = await context.params
  const url = new URL(request.url)
  const format = url.searchParams.get("format") ?? "sampled"

  const detail = await convex.query(api.playtesting.adminSessionDetail, { sessionId }).catch(() => null)
  if (!detail || !detail.session.hasTranscript || !detail.session.transcriptKey) {
    return NextResponse.json({ error: "Transcript not available for this session." }, { status: 404 })
  }

  const transcript = await readPlaytestTranscript(detail.session.transcriptKey)
  if (!transcript) {
    return NextResponse.json({ error: "Stored transcript could not be loaded." }, { status: 404 })
  }

  const safeId = sessionId.replace(/[^A-Za-z0-9_-]/g, "")
  let payload: unknown
  let filename: string
  if (format === "regression") {
    payload = sanitizeTranscriptForRegression(transcript)
    filename = `playtest-${safeId}-regression.json`
  } else if (format === "bench") {
    payload = {
      sessionId: transcript.sessionId,
      adventureId: transcript.adventureId,
      provider: transcript.provider,
      model: transcript.model,
      effort: transcript.effort,
      entries: transcriptToBenchEntries(transcript),
    }
    filename = `playtest-${safeId}-bench.json`
  } else {
    payload = transcriptToSampledRounds(transcript)
    filename = `playtest-${safeId}-sampled-rounds.json`
  }

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  })
}
