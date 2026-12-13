"use server"

import { auth } from "@clerk/nextjs/server"
import { draftHeroConcept, type HeroConcept } from "@d20/gm-core/character/hero-draft"
import { allowsHero, buildHero, heroMakingSchema, makeHero, storiedHero } from "@d20/gm-core/character/hero-make"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { createServerLlm } from "@/lib/gm-server/llm"
import { heroCreation } from "@/lib/heroes/creation"
import type { PCTemplate } from "@/types/character"

const clip = (value: string | undefined, max: number) => (value ?? "").trim().slice(0, max)

// Generates a starting name and background via the site's budgeted LLM (used outside hosted games).
export async function generateHeroIdea(input: { planId?: string; race: string; archetype: string; gender?: string; hook?: string; people?: string }): Promise<{ concept?: HeroConcept; error?: string }> {
  const { userId } = await auth()
  if (!userId) return { error: "Sign in to generate a hero." }
  const race = clip(input.race, 60)
  const archetype = clip(input.archetype, 60)
  if (!race || !archetype) return { error: "Choose a species and class first." }
  const { adventure } = await heroCreation(input.planId)
  try {
    const concept = await draftHeroConcept(createServerLlm(), {
      race,
      archetype,
      gender: clip(input.gender, 40) || undefined,
      adventure: adventure && { title: adventure.title, teaser: adventure.teaser, hooks: adventure.hooks, hookPrompt: adventure.hookPrompt },
      hook: clip(input.hook, 300) || undefined,
      people: clip(input.people, 40) || undefined,
    })
    return { concept }
  } catch (error) {
    console.error("[generateHeroIdea] Could not generate hero concept:", error)
    return { error: "Could not generate a hero idea right now. Retry." }
  }
}

// Makes a hero from the player's rules choices, for the adventure they are made for: the engine builds the sheet, and
// one call writes the story to fit it. Nothing is saved. In a hosted game the host's AI has written the story already,
// in the finished job `jobId` names (app/api/adventure/[adventureId]/hero-idea), and writes their arrival once the hero
// takes a seat. A host's app from before it wrote stories finishes that job without one, so the site writes it then.
export async function draftHero(input: { planId?: string; jobId?: string; name: string; gender?: string; idea?: string; hook?: string; people?: string; making: unknown }): Promise<{ draft?: PCTemplate; error?: string }> {
  const { userId } = await auth()
  if (!userId) return { error: "Sign in to create a hero." }
  const name = clip(input.name, 80)
  if (!name) return { error: "Give your hero a name." }
  const making = heroMakingSchema.safeParse(input.making)
  if (!making.success) return { error: "Those rules choices could not be read. Choose them again." }
  const built = buildHero(making.data)
  if ("problems" in built) return { error: `These choices do not make a legal hero: ${built.problems.join(". ")}.` }
  const { options, adventure } = await heroCreation(input.planId)
  if (!allowsHero(options, built.record)) return { error: "Choose one of the listed races and classes." }
  const who = { name, gender: clip(input.gender, 40), people: clip(input.people, 40) || undefined }
  try {
    if (input.jobId) {
      const job = await convex.query(api.hosting.getJob, { secret: serverSecret(), jobId: input.jobId as Id<"gmJobs"> })
      if (!job || job.kind !== "heroIdea" || job.userId !== userId || job.status !== "done") return { error: "The host’s story for this hero could not be found. Retry." }
      if (job.heroStory) return { draft: { ...storiedHero(who, built, job.heroStory), id: "", image: "", type: "pc", effects: [] } }
    }
    const { hero } = await makeHero(
      createServerLlm(),
      { ...who, idea: clip(input.idea, 1200) },
      making.data,
      adventure && { title: adventure.title, teaser: adventure.teaser },
      clip(input.hook, 300)
    )
    return { draft: { ...hero, id: "", image: "", type: "pc", effects: [] } }
  } catch (error) {
    console.error("[draftHero] The hero could not be written:", error)
    return { error: "The hero could not be created. Retry." }
  }
}
