import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import { deletePlaytestTranscriptKeys } from "@/lib/playtesting/s3"

const BATCH = 300

/** Deletes rows and S3 transcripts past their retention window, a batch at a time, until none are left or rounds run out. */
export async function purgeExpiredPlaytesting(rounds = 1) {
  const total = { deletedEvents: 0, deletedErrors: 0, deletedSessions: 0, clearedTranscriptRefs: 0, deletedTranscripts: 0 }
  for (let i = 0; i < rounds; i++) {
    const result = await convex.mutation(api.playtesting.purgeExpiredData, { limit: BATCH })
    const s3 = await deletePlaytestTranscriptKeys(result.expiredTranscriptKeys)
    total.deletedEvents += result.deletedEvents
    total.deletedErrors += result.deletedErrors
    total.deletedSessions += result.deletedSessions
    total.clearedTranscriptRefs += result.clearedTranscriptRefs
    total.deletedTranscripts += s3.deleted
    const more = [result.deletedEvents, result.deletedErrors, result.deletedSessions, result.clearedTranscriptRefs].includes(BATCH)
    if (!more) break
  }
  return total
}
