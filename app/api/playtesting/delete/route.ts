import { deleteInstallationRequestSchema } from "@d20/gm-core/telemetry"
import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import {
  dailyGlobalBucket,
  extractInstallSecret,
  hashInstallationSecret,
  hourlyInstallBucket,
  hourlyIpBucket,
} from "@/lib/playtesting/auth"
import { deletePlaytestTranscriptKeys } from "@/lib/playtesting/s3"

export const maxDuration = 30

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const MAX_BODY_BYTES = 4 * 1024

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

/**
 * Self-service deletion endpoint for opt-in desktop participants (no account required).
 * Always available even when new data collection is paused so participants can delete shared data at any time.
 */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return refuse("Unsupported content type.", 415)
  }

  const secret = extractInstallSecret(request)
  if (!secret) {
    return refuse("Missing installation secret.", 401)
  }

  const rawBody = await request.text()
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return refuse("Request too large.", 413)
  }

  let json: unknown = null
  try {
    json = JSON.parse(rawBody)
  } catch {
    return refuse("Invalid JSON payload.", 400)
  }

  const parsed = deleteInstallationRequestSchema.safeParse(json)
  if (!parsed.success) {
    return refuse(parsed.error.issues[0]?.message ?? "Invalid deletion request.", 400)
  }

  const { installationId } = parsed.data

  try {
    const rate = await convex.mutation(api.playtesting.consumeRateLimit, {
      checks: [
        { bucketKey: hourlyInstallBucket(installationId, "delete"), limit: 10, windowMs: HOUR_MS },
        { bucketKey: hourlyIpBucket(request, "delete"), limit: 30, windowMs: HOUR_MS },
        { bucketKey: dailyGlobalBucket("delete"), limit: 1_000, windowMs: DAY_MS },
      ],
    })
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many deletion requests. Try again later." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) } }
      )
    }

    const result = await convex.mutation(api.playtesting.deleteInstallationData, {
      installationId,
      secretHash: hashInstallationSecret(secret),
    })

    if (!result.ok) {
      return refuse("Installation credentials mismatch.", 403)
    }

    const s3Result = await deletePlaytestTranscriptKeys(result.transcriptKeys)
    return NextResponse.json({
      ok: true,
      deletedSessions: result.deletedSessions,
      deletedEvents: result.deletedEvents,
      deletedErrors: result.deletedErrors,
      deletedTranscripts: s3Result.deleted,
    })
  } catch (error) {
    console.error("[playtesting/delete] failed", error)
    return refuse("Could not complete data deletion.", 503)
  }
}
