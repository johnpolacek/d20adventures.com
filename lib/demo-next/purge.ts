import { api, convex } from "@/lib/convex/server"
import { STEP_DAYS } from "./steps"

const BATCH = 500

/** Deletes demo steps past their 180 days, a batch at a time. */
export async function purgeDemoSteps(rounds = 10) {
  const beforeDay = new Date(Date.now() - STEP_DAYS * 86_400_000).toISOString().slice(0, 10)
  let deleted = 0
  for (let i = 0; i < rounds; i++) {
    const gone = await convex.mutation(api.demoSteps.purge, { beforeDay, limit: BATCH })
    deleted += gone
    if (gone < BATCH) break
  }
  return deleted
}
