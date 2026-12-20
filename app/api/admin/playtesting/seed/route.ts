import { TELEMETRY_SCHEMA_VERSION } from "@d20/gm-core/telemetry"
import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { eventEncounterId, eventTurnOrder, summarizePlaytestEvent } from "@/lib/playtesting/auth"
import { deletePlaytestTranscriptKeys, savePlaytestTranscript } from "@/lib/playtesting/s3"
import { buildSyntheticPlaytestingBundles } from "@/lib/playtesting/synthetic"

export const maxDuration = 30

export async function POST() {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const bundles = buildSyntheticPlaytestingBundles()
    let acceptedEvents = 0
    let dedupedEvents = 0
    let seededTranscripts = 0

    for (const bundle of bundles) {
      const res = await convex.mutation(api.playtesting.ingestEventBatch, {
        schemaVersion: TELEMETRY_SCHEMA_VERSION,
        installationId: bundle.installationId,
        secretHash: bundle.secretHash,
        isSynthetic: true,
        env: bundle.env,
        events: bundle.events.map((ev) => ({
          eventId: ev.eventId,
          sessionId: ev.sessionId,
          seq: ev.seq,
          ts: ev.ts,
          type: ev.type,
          summary: summarizePlaytestEvent(ev),
          ...(eventEncounterId(ev) ? { encounterId: eventEncounterId(ev) } : {}),
          ...(eventTurnOrder(ev) !== undefined ? { turnOrder: eventTurnOrder(ev) } : {}),
          payloadJson: JSON.stringify(ev.data),
        })),
      })
      if (res.ok) {
        acceptedEvents += res.accepted
        dedupedEvents += res.deduped
      }

      if (bundle.transcript) {
        const stored = await savePlaytestTranscript(bundle.transcript, { synthetic: true })
        await convex.mutation(api.playtesting.recordTranscriptUpload, {
          schemaVersion: TELEMETRY_SCHEMA_VERSION,
          installationId: bundle.installationId,
          secretHash: bundle.secretHash,
          isSynthetic: true,
          sessionId: bundle.transcript.sessionId,
          saveId: bundle.transcript.saveId,
          adventureId: bundle.transcript.adventureId,
          settingId: bundle.transcript.settingId,
          ...(bundle.transcript.difficulty ? { difficulty: bundle.transcript.difficulty } : {}),
          appVersion: bundle.transcript.appVersion,
          os: bundle.env.os,
          arch: bundle.env.arch,
          provider: bundle.transcript.provider,
          ...(bundle.transcript.model ? { model: bundle.transcript.model } : {}),
          ...(bundle.transcript.effort ? { effort: bundle.transcript.effort } : {}),
          outcome: bundle.transcript.outcome,
          rounds: bundle.transcript.rounds.length,
          transcriptKey: stored.key,
          transcriptBytes: stored.bytes,
          capturedAt: bundle.transcript.capturedAt,
        })
        seededTranscripts++
      }
    }

    return NextResponse.json({
      ok: true,
      sessions: bundles.length,
      acceptedEvents,
      dedupedEvents,
      seededTranscripts,
    })
  } catch (error) {
    console.error("[admin/playtesting/seed] failed", error)
    return NextResponse.json({ error: "Failed to seed synthetic playtesting sessions." }, { status: 500 })
  }
}

export async function DELETE() {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const purged = await convex.mutation(api.playtesting.purgeSyntheticData, {})
    const s3 = await deletePlaytestTranscriptKeys(purged.transcriptKeys)
    return NextResponse.json({
      ok: true,
      deletedSessions: purged.deletedSessions,
      deletedEvents: purged.deletedEvents,
      deletedErrors: purged.deletedErrors,
      deletedInstallations: purged.deletedInstallations,
      deletedTranscripts: s3.deleted,
    })
  } catch (error) {
    console.error("[admin/playtesting/seed] purge failed", error)
    return NextResponse.json({ error: "Failed to purge synthetic playtesting data." }, { status: 500 })
  }
}
