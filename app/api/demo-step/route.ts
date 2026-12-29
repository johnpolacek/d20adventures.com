import { auth } from "@clerk/nextjs/server"
import { z } from "zod"
import { nextPage } from "@/lib/demo-next/pages"
import { recordDemoSteps } from "@/lib/demo-next/record"
import { DEMO_STEPS } from "@/lib/demo-next/steps"

export const maxDuration = 15

const body = z.object({ settingId: z.string().max(100), planId: z.string().max(100), step: z.enum(DEMO_STEPS) })

// A press on the page that leads from the web demo to its next adventure. `email` is kept by the action that sends it.
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success || parsed.data.step === "email" || !nextPage(parsed.data.settingId, parsed.data.planId)) return new Response(null, { status: 400 })
  const { userId } = await auth()
  await recordDemoSteps(parsed.data.planId, [parsed.data.step], userId)
  return new Response(null, { status: 204 })
}
