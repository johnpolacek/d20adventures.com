import { headers } from "next/headers"
import { after } from "next/server"
import { api, convex } from "@/lib/convex/server"
import { isBotUserAgent } from "@/lib/host/share-visits-helpers"
import type { DemoStep } from "./steps"

/** Keeps the steps a visitor took, after the response is sent. A failure is dropped, so it never holds up the page. */
export async function recordDemoSteps(planId: string, steps: DemoStep[], userId: string | null) {
  if (isBotUserAgent((await headers()).get("user-agent"))) return
  after(() =>
    convex
      .mutation(api.demoSteps.record, { planId, steps, ...(userId ? { userId } : {}) })
      .catch((error) => console.error("[demo-steps] not recorded", error))
  )
}
