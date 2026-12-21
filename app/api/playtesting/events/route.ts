import {
  MAX_EVENTS_BODY_BYTES,
  eventsBatchRequestSchema,
  sanitizeDiagnosticEntry,
  sanitizeText,
  type PlaytestEvent,
} from "@d20/gm-core/telemetry"
import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import {
  dailyGlobalBucket,
  eventEncounterId,
  eventTurnOrder,
  extractInstallSecret,
  hashInstallationSecret,
  hourlyInstallBucket,
  hourlyIpBucket,
  isPlaytestingIngestEnabled,
  summarizePlaytestEvent,
} from "@/lib/playtesting/auth"

export const maxDuration = 30

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

const refuse = (error: string, status: number, extra?: Record<string, unknown>) =>
  NextResponse.json({ error, ...extra }, { status })

function sanitizeEventForStorage(event: PlaytestEvent): PlaytestEvent {
  if (event.type !== "technical_error") return event
  const clean = sanitizeDiagnosticEntry({
    id: event.eventId,
    ts: event.ts,
    category: event.data.category,
    code: event.data.code,
    severity: event.data.severity,
    message: event.data.message,
    source: event.data.source,
    encounterId: event.data.encounterId,
    turnOrder: event.data.turnOrder,
    assetPath: event.data.assetPath,
    graphicsTier: event.data.graphicsTier,
    recoverable: event.data.recoverable,
    stack: event.data.stack,
    context: event.data.context,
  })
  return {
    ...event,
    data: {
      category: clean.category,
      code: clean.code,
      severity: clean.severity,
      message: clean.message,
      source: clean.source,
      fingerprint: clean.fingerprint,
      ...(clean.encounterId ? { encounterId: clean.encounterId } : {}),
      ...(clean.turnOrder !== undefined ? { turnOrder: clean.turnOrder } : {}),
      ...(clean.assetPath ? { assetPath: clean.assetPath } : {}),
      ...(clean.graphicsTier ? { graphicsTier: clean.graphicsTier } : {}),
      recoverable: clean.recoverable,
      ...(clean.stack ? { stack: clean.stack } : {}),
      ...(clean.context ? { context: clean.context } : {}),
    },
  }
}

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
  if (Number.isFinite(contentLength) && contentLength > MAX_EVENTS_BODY_BYTES) {
    return refuse("Batch payload too large.", 413)
  }

  const rawBody = await request.text()
  if (Buffer.byteLength(rawBody, "utf8") > MAX_EVENTS_BODY_BYTES) {
    return refuse("Batch payload too large.", 413)
  }

  let json: unknown = null
  try {
    json = JSON.parse(rawBody)
  } catch {
    return refuse("Invalid JSON payload.", 400)
  }

  const parsed = eventsBatchRequestSchema.safeParse(json)
  if (!parsed.success) {
    return refuse(parsed.error.issues[0]?.message ?? "Invalid playtesting payload.", 400)
  }

  const { schemaVersion, installationId, env, events } = parsed.data

  try {
    const rate = await convex.mutation(api.playtesting.consumeRateLimit, {
      checks: [
        { bucketKey: hourlyInstallBucket(installationId, "events"), limit: 120, windowMs: HOUR_MS },
        { bucketKey: hourlyIpBucket(request, "events"), limit: 200, windowMs: HOUR_MS },
        { bucketKey: dailyGlobalBucket("events"), limit: 25_000, windowMs: DAY_MS },
      ],
    })
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) } }
      )
    }

    const sanitizedEvents = events.map(sanitizeEventForStorage)
    const result = await convex.mutation(api.playtesting.ingestEventBatch, {
      schemaVersion,
      installationId,
      secretHash: hashInstallationSecret(secret),
      isSynthetic: false,
      env: {
        appVersion: sanitizeText(env.appVersion, 40),
        os: sanitizeText(env.os, 32),
        ...(env.osVersion ? { osVersion: sanitizeText(env.osVersion, 48) } : {}),
        arch: sanitizeText(env.arch, 32),
        ...(env.gpuRenderer ? { gpuRenderer: sanitizeText(env.gpuRenderer, 120) } : {}),
      },
      events: sanitizedEvents.map((ev) => ({
        eventId: ev.eventId,
        sessionId: ev.sessionId,
        seq: ev.seq,
        ts: ev.ts,
        type: ev.type,
        summary: summarizePlaytestEvent(ev),
        ...(eventEncounterId(ev) ? { encounterId: eventEncounterId(ev) } : {}),
        ...(eventTurnOrder(ev) !== undefined ? { turnOrder: eventTurnOrder(ev) } : {}),
        payloadJson: JSON.stringify(ev.data).slice(0, 8000),
      })),
    })

    if (!result.ok) {
      return refuse("Installation credentials mismatch.", 403)
    }

    return NextResponse.json({
      ok: true,
      accepted: result.accepted,
      deduped: result.deduped,
    })
  } catch (error) {
    console.error("[playtesting/events] ingest failed", error)
    return refuse("Could not record playtesting events.", 503)
  }
}
