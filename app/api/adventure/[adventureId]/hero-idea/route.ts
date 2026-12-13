import { auth } from "@clerk/nextjs/server"
import { allowsHero, buildHero, heroMakingSchema } from "@d20/gm-core/character/hero-make"
import { heroRules } from "@d20/gm-core/sheet/create"
import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { heroCreation } from "@/lib/heroes/creation"
import { isHostOnline } from "@/lib/host/server"

const clip = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "")

// Queues a job for the GM Host's desktop app, so the host's AI writes it: a hero concept in a hosted adventure waiting
// for players, or with `making`, the story of a hero made from those rules choices, in a game under way too.
export async function POST(request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: "Sign in to generate a hero." }, { status: 401 })

  try {
    const { adventureId } = await params
    const body = (await request.json().catch(() => ({}))) as { race?: unknown; archetype?: unknown; gender?: unknown; hook?: unknown; people?: unknown; name?: unknown; idea?: unknown; making?: unknown }
    let race = clip(body.race, 60)
    let archetype = clip(body.archetype, 60)
    const gender = clip(body.gender, 40)
    const hook = clip(body.hook, 300)
    const people = clip(body.people, 40)
    const adventure = await convex.query(api.adventure.getAdventureById, { adventureId: adventureId as Id<"adventures"> }).catch(() => null)
    if (!adventure?.host) return NextResponse.json({ error: "This adventure is not hosted." }, { status: 400 })
    let story: { name: string; idea?: string; rules: ReturnType<typeof heroRules> } | undefined
    if (body.making !== undefined) {
      const name = clip(body.name, 80)
      const idea = clip(body.idea, 1200)
      if (!name) return NextResponse.json({ error: "Give your hero a name." }, { status: 400 })
      const making = heroMakingSchema.safeParse(body.making)
      if (!making.success) return NextResponse.json({ error: "Those rules choices could not be read. Choose them again." }, { status: 400 })
      const built = buildHero(making.data)
      if ("problems" in built) return NextResponse.json({ error: `These choices do not make a legal hero: ${built.problems.join(". ")}.` }, { status: 400 })
      const { options } = await heroCreation(adventure.planId)
      if (!allowsHero(options, built.record)) return NextResponse.json({ error: "Choose one of the listed races and classes." }, { status: 400 })
      race = built.record.race
      archetype = built.record.archetype
      story = { name, ...(idea ? { idea } : {}), rules: heroRules(built.sheet, built.gear) }
    } else if (adventure.status !== "waitingForPlayers" || adventure.currentTurnId) {
      return NextResponse.json({ error: "This game has already started." }, { status: 409 })
    }
    if (!race || !archetype) return NextResponse.json({ error: "Choose a species and class first." }, { status: 400 })

    const jobId = await convex.mutation(api.hosting.queueHeroIdea, {
      secret: serverSecret(),
      adventureId: adventure._id,
      userId,
      text: JSON.stringify({ race, archetype, ...(gender ? { gender } : {}), ...(hook ? { hook } : {}), ...(people ? { people } : {}), ...(story ? { story } : {}) }),
    })

    return NextResponse.json({ jobId, hostOnline: await isHostOnline(adventure) })
  } catch (error) {
    console.error("[hero-idea] Failed to queue hero concept job:", error)
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not reach the GM Host." }, { status: 500 })
  }
}

// Polls a queued hero job for the signed-in user who requested it.
export async function GET(request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: "Sign in to check your hero." }, { status: 401 })

  const { adventureId } = await params
  const jobId = new URL(request.url).searchParams.get("jobId")
  if (!jobId) return NextResponse.json({ error: "Missing jobId." }, { status: 400 })

  const job = await convex.query(api.hosting.getJob, { secret: serverSecret(), jobId: jobId as Id<"gmJobs"> }).catch(() => null)
  if (!job || job.adventureId !== adventureId || job.kind !== "heroIdea" || job.userId !== userId) {
    return NextResponse.json({ error: "Generation request not found." }, { status: 404 })
  }

  return NextResponse.json({
    status: job.status,
    heroConcept: job.heroConcept,
    error: job.error,
  })
}
