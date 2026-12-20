import { randomBytes } from "node:crypto"
import { heroConceptSchema, heroStorySchema } from "@d20/gm-core/character/hero-draft"
import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { deviceFromRequest } from "@/lib/desktop/server"
import { arrivalJob, type HostedAction, hostErrorResponse, hostedAdventure, paintedArt, queueAction, reportedArrival, savePaintedArt } from "@/lib/host/server"

// The host's app asks for the next GM job, which also tells guests it is online, and reports each one done or failed.
export async function POST(request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  const { device, error } = await deviceFromRequest(request)
  if (error) return error
  try {
    const adventureId = (await params).adventureId as Id<"adventures">
    const body = (await request.json()) as {
      op?: string
      jobId?: string
      error?: string
      answer?: unknown
      suggestions?: unknown
      arrival?: unknown
      heroConcept?: unknown
      heroStory?: unknown
      painted?: unknown
      picture?: unknown
      data?: unknown
      progress?: unknown
    } & Partial<HostedAction>
    if (body.op === "claim") {
      const job = await convex.mutation(api.hosting.claimJob, { secret: serverSecret(), adventureId, userId: device.userId })
      return NextResponse.json({ job: job && (await arrivalJob(job)) })
    }
    // A watch ticket, with the Convex address to use it at: the worker follows its queue live (convex/watch.ts
    // hostQueue) and claims a job as soon as one waits, where it used to ask every few seconds.
    if (body.op === "watch") {
      await hostedAdventure(adventureId, device.userId)
      const watch = randomBytes(32).toString("base64url")
      await convex.mutation(api.watch.issue, { token: watch, adventureId, userId: device.userId })
      return NextResponse.json({ watch, convex: process.env.NEXT_PUBLIC_CONVEX_URL })
    }
    // The host plays too. Their actions queue like a guest's, so the worker takes every action in order.
    if (body.op === "queue") {
      const adventure = await hostedAdventure(adventureId, device.userId)
      const outcome = await queueAction(adventure, device.userId, body as HostedAction)
      return NextResponse.json({ jobId: typeof outcome === "string" ? outcome : undefined })
    }
    // A paint job sends its pictures one at a time, then finishes with painted.
    if (body.op === "art" && body.jobId) {
      await hostedAdventure(adventureId, device.userId)
      await savePaintedArt(adventureId, body.jobId, body.picture, body.data)
      return NextResponse.json({ ok: true })
    }
    // Long-running background jobs (e.g. 3D figure builds) refresh their heartbeat and optional stage label.
    if (body.op === "heartbeat" && body.jobId) {
      await hostedAdventure(adventureId, device.userId)
      const progress = typeof body.progress === "string" && body.progress.trim() ? body.progress.trim().slice(0, 120) : undefined
      const outcome = await convex.mutation(api.hosting.heartbeatJob, {
        secret: serverSecret(),
        adventureId,
        jobId: body.jobId as Id<"gmJobs">,
        userId: device.userId,
        ...(progress ? { progress } : {}),
      })
      return NextResponse.json({ ok: true, alive: outcome.alive })
    }
    if (body.op === "finish" && body.jobId) {
      // A suggest job finishes with its replies, kept short enough for a chip and the reply box.
      const suggestions = Array.isArray(body.suggestions)
        ? body.suggestions
            .filter((s): s is { label: string; text: string } => typeof s?.label === "string" && typeof s?.text === "string" && Boolean(s.label.trim() && s.text.trim()))
            .slice(0, 3)
            .map((s) => ({ label: s.label.trim().slice(0, 60), text: s.text.trim().slice(0, 600) }))
        : undefined
      // An arrival job finishes with the hero's arrival.
      const arrival = reportedArrival(body.arrival)
      // A heroIdea job finishes with a generated name and background.
      const parsedConcept = body.heroConcept ? heroConceptSchema.safeParse(body.heroConcept) : undefined
      const heroConcept = parsedConcept?.success ? parsedConcept.data : undefined
      // Or, where it asked for one, with the story of a hero the player made.
      const parsedStory = body.heroStory ? heroStorySchema.safeParse(body.heroStory) : undefined
      const cut = (value: string) => value.slice(0, 4000)
      const heroStory = parsedStory?.success
        ? {
            appearance: cut(parsedStory.data.appearance),
            personality: cut(parsedStory.data.personality),
            background: cut(parsedStory.data.background),
            motivation: cut(parsedStory.data.motivation),
            behavior: cut(parsedStory.data.behavior),
          }
        : undefined
      await hostedAdventure(adventureId, device.userId)
      const art = body.painted === true && !body.error ? await paintedArt(adventureId, body.jobId) : undefined
      const outcome = await convex.mutation(api.hosting.finishJob, {
        secret: serverSecret(),
        jobId: body.jobId as Id<"gmJobs">,
        userId: device.userId,
        error: body.error?.slice(0, 500),
        answer: typeof body.answer === "string" ? body.answer.trim().slice(0, 1800) : undefined,
        suggestions,
        ...(arrival ? { arrival } : {}),
        ...(art ? { art } : {}),
        ...(heroConcept ? { heroConcept } : {}),
        ...(heroStory ? { heroStory } : {}),
      })
      return NextResponse.json({ ok: true, finished: outcome.finished, status: outcome.status })
    }
    return NextResponse.json({ error: "Unknown job request." }, { status: 400 })
  } catch (e) {
    return hostErrorResponse(e)
  }
}
