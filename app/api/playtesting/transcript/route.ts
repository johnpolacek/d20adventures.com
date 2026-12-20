import {
  MAX_TRANSCRIPT_BODY_BYTES,
  sanitizeText,
  sanitizeTranscriptForUpload,
  sharedTranscriptSchema,
} from "@d20/gm-core/telemetry"
import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import {
  dailyGlobalBucket,
  extractInstallSecret,
  hashInstallationSecret,
  hourlyInstallBucket,
  hourlyIpBucket,
  isPlaytestingIngestEnabled,
} from "@/lib/playtesting/auth"
import { savePlaytestTranscript } from "@/lib/playtesting/s3"

export const maxDuration = 30

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

const refuse = (error: string, status: number, extra?: Record<string, unknown>) =>
  NextResponse.json({ error, ...extra }, { status })

export async function POST(request: Request) {
  if (!isPlaytestingIngestEnabled()) {
    return refuse("Playtesting collection is not currently enabled.", 503, { disabled: true })
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return refuse("Unsupported content type.", 415)
  }

  const secret = extractInstallSecret(request)
  if (!secret) {
    return refuse("Missing installation secret.", 401)
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0")
  if (Number.isFinite(contentLength) && contentLength > MAX_TRANSCRIPT_BODY_BYTES) {
    return refuse("Transcript payload too large.", 413)
  }

  const rawBody = await request.text()
  if (Buffer.byteLength(rawBody, "utf8") > MAX_TRANSCRIPT_BODY_BYTES) {
    return refuse("Transcript payload too large.", 413)
  }

  let json: unknown = null
  try {
    json = JSON.parse(rawBody)
  } catch {
    return refuse("Invalid JSON payload.", 400)
  }

  const parsed = sharedTranscriptSchema.safeParse(json)
  if (!parsed.success) {
    return refuse(parsed.error.issues[0]?.message ?? "Invalid transcript payload.", 400)
  }

  const clean = sanitizeTranscriptForUpload(parsed.data)

  try {
    const rate = await convex.mutation(api.playtesting.consumeRateLimit, {
      checks: [
        { bucketKey: hourlyInstallBucket(clean.installationId, "transcript"), limit: 20, windowMs: HOUR_MS },
        { bucketKey: hourlyIpBucket(request, "transcript"), limit: 40, windowMs: HOUR_MS },
        { bucketKey: dailyGlobalBucket("transcript"), limit: 1_000, windowMs: DAY_MS },
      ],
    })
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) } }
      )
    }

    const secretHash = hashInstallationSecret(secret)
    const auth = await convex.query(api.playtesting.authorizeTranscriptUpload, {
      installationId: clean.installationId,
      secretHash,
      sessionId: clean.sessionId,
    })
    if (!auth.ok) {
      return refuse("Installation credentials mismatch.", 403)
    }

    const stored = await savePlaytestTranscript(clean, { synthetic: false })
    const result = await convex.mutation(api.playtesting.recordTranscriptUpload, {
      schemaVersion: clean.schemaVersion,
      installationId: clean.installationId,
      secretHash,
      isSynthetic: false,
      sessionId: clean.sessionId,
      saveId: clean.saveId,
      adventureId: clean.adventureId,
      settingId: clean.settingId,
      ...(clean.difficulty ? { difficulty: clean.difficulty } : {}),
      appVersion: sanitizeText(clean.appVersion, 40),
      provider: sanitizeText(clean.provider, 120),
      ...(clean.model ? { model: sanitizeText(clean.model, 120) } : {}),
      ...(clean.effort ? { effort: sanitizeText(clean.effort, 120) } : {}),
      outcome: clean.outcome,
      rounds: clean.rounds.length,
      transcriptKey: stored.key,
      transcriptBytes: stored.bytes,
      capturedAt: clean.capturedAt,
    })

    if (!result.ok) {
      return refuse("Installation credentials mismatch.", 403)
    }

    return NextResponse.json({
      ok: true,
      sessionId: clean.sessionId,
      bytes: stored.bytes,
    })
  } catch (error) {
    console.error("[playtesting/transcript] upload failed", error)
    return refuse("Could not store shared transcript.", 503)
  }
}
