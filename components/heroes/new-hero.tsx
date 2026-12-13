"use client"

import type { HeroConcept } from "@d20/gm-core/character/hero-draft"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import slugify from "slugify"
import { toast } from "@d20/ui/toast"
import { draftHero, generateHeroIdea } from "@/app/_actions/hero-draft"
import { joinAdventure, requestSeat } from "@/app/_actions/join-adventure"
import { saveCharacterTemplateAction } from "@/app/_actions/save-character-template"
import type { HeroDraft } from "@/apps/desktop/runtime/heroes"
import { heroFigure } from "@/apps/desktop/src/figures"
import { HeroCreator, type HeroIdea, type HeroMaking } from "@/apps/desktop/src/hero-creator"
import type { HeroCreation } from "@/lib/heroes/creation"
import { type FigurePolicy, HERO_SILHOUETTE, type PortraitPolicy, playerArtNote } from "@d20/gm-core/host/figures"
import type { PCTemplate } from "@/types/character"

// The lobby a hero is made from: it joins that game once saved, then the player goes back to the lobby's link.
// A hosted lobby carries its host's art settings, so the player is told what art their hero gets.
export type HeroLobby = { href: string; settingId: string; planId: string; adventureId: string; hosted: boolean; art?: { portrait: PortraitPolicy; figure: FigurePolicy } }

const POLL_INTERVAL_MS = 900
const HOST_GENERATE_TIMEOUT_MS = 60_000
// A story is longer to write, and in a game under way it waits for the GM to finish a turn first.
const HOST_STORY_TIMEOUT_MS = 180_000

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve()
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    signal.addEventListener("abort", onAbort, { once: true })
  })

// The website's hero creator: the app's, with the races, classes and hooks of the adventure it is made for. In a hosted
// game the hero takes an open seat with the hook the player chose, for the host's GM to write their arrival.
export function NewHero({
  creation,
  lobby,
  inline,
  onClose,
  onPendingSeat,
  back,
}: {
  /** False leaves Back to Heroes out of the creator's header, for a lobby that draws its own. */
  back?: boolean
  creation: HeroCreation
  lobby?: HeroLobby
  /** Renders inline on the lobby page without navigating away. */
  inline?: boolean
  onClose?: () => void
  /** Called in inline hosted lobbies when the hero was saved and is now waiting on host approval. */
  onPendingSeat?: (name: string) => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const hook = useRef("")
  const generateAbort = useRef<AbortController | null>(null)

  useEffect(() => () => generateAbort.current?.abort(), [])

  const leave = () => {
    generateAbort.current?.abort()
    if (onClose) return onClose()
    if (lobby) router.push(lobby.href)
    else router.back()
  }

  // Asks the GM Host's AI for something through gmJobs and waits for it. Nothing comes back once the player has been
  // told why, or has left.
  const askHost = async (body: object, timeoutMs: number, failed: string): Promise<{ jobId: string; heroConcept?: HeroConcept } | undefined> => {
    if (!lobby) return undefined
    generateAbort.current?.abort()
    const controller = new AbortController()
    generateAbort.current = controller
    const url = `/api/adventure/${lobby.adventureId}/hero-idea`
    try {
      const startRes = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
      const startJson = (await startRes.json().catch(() => ({}))) as { jobId?: string; hostOnline?: boolean; error?: string }
      if (!startRes.ok || !startJson.jobId) {
        toast.error(startJson.error ?? "Could not reach the GM Host.")
        return undefined
      }
      if (startJson.hostOnline === false) {
        toast("Waiting for the GM Host's app to come online…")
      }

      const deadline = Date.now() + timeoutMs
      while (!controller.signal.aborted && Date.now() < deadline) {
        await sleep(POLL_INTERVAL_MS, controller.signal)
        if (controller.signal.aborted) return undefined
        const pollRes = await fetch(`${url}?jobId=${encodeURIComponent(startJson.jobId)}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        const pollJson = (await pollRes.json().catch(() => ({}))) as { status?: string; heroConcept?: HeroConcept; error?: string }
        if (!pollRes.ok || pollJson.status === "failed") {
          toast.error(pollJson.error ?? failed)
          return undefined
        }
        if (pollJson.status === "done") return { jobId: startJson.jobId, heroConcept: pollJson.heroConcept }
      }
      if (!controller.signal.aborted) {
        toast.error("The GM Host didn't respond in time. Make sure the host has D20 Adventures open.")
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(error instanceof Error ? error.message : "Could not reach the GM Host.")
      }
    }
    return undefined
  }

  // Generates a starting name and background. In a hosted game this runs on the GM Host's AI.
  const onGenerate = async (input: { race: string; archetype: string; gender?: string; hook?: string; people?: string }): Promise<HeroConcept | undefined> => {
    if (lobby?.hosted) {
      const failed = "The GM Host could not generate a hero idea."
      const done = await askHost(input, HOST_GENERATE_TIMEOUT_MS, failed)
      if (done && !done.heroConcept) toast.error(failed)
      return done?.heroConcept
    }

    const { concept, error } = await generateHeroIdea({ ...input, planId: creation.adventure?.planId }).catch(() => ({
      concept: undefined,
      error: "Could not generate a hero idea right now. Retry.",
    }))
    if (error) toast.error(error)
    return concept
  }

  // Builds the hero and has their story written, in a hosted game by the GM Host's AI.
  const onDraft = async (idea: HeroIdea, making: HeroMaking) => {
    setBusy(true)
    hook.current = idea.hook.trim()
    const hosted = lobby?.hosted ? await askHost({ ...idea, making }, HOST_STORY_TIMEOUT_MS, "The GM Host could not write your hero's story.") : undefined
    if (lobby?.hosted && !hosted) {
      setBusy(false)
      return undefined
    }
    const { draft, error } = await draftHero({ ...idea, making, jobId: hosted?.jobId, planId: creation.adventure?.planId }).catch(() => ({ draft: undefined, error: "The hero could not be created. Retry." }))
    setBusy(false)
    if (error) toast.error(error)
    return draft && { ...draft, gender: draft.gender ?? "" }
  }

  const onSave = async ({ figure: _f, painted: _p, arrivals: _a, ...hero }: HeroDraft & { figure: string; painted?: boolean }, making?: HeroMaking) => {
    if (!making) return false
    setBusy(true)
    try {
      // A hero the host will paint wears a silhouette until then. Otherwise their portrait is the stock figure they stand as.
      const image =
        lobby?.hosted && lobby.art?.portrait === "paint" ? HERO_SILHOUETTE : heroFigure({ id: hero.name, race: hero.race, gender: hero.gender }).art.portrait
      const saved = await saveCharacterTemplateAction({ character: { ...hero, id: slugify(hero.name, { lower: true, strict: true }), image } as PCTemplate, making })
      if (!saved.success || !saved.characterId) {
        toast.error(saved.error ?? "The hero could not be saved.")
        return false
      }
      if (!lobby) {
        router.push("/player")
        return true
      }
      if (lobby.hosted) {
        const { seated, error } = await requestSeat({ adventureId: lobby.adventureId, characterId: saved.characterId, hook: hook.current || undefined })
        if (error) {
          toast.error(`${hero.name} is saved, but ${error.charAt(0).toLowerCase()}${error.slice(1)}`)
          return false
        }
        if (inline && !seated && onPendingSeat) {
          onPendingSeat(hero.name)
          return true
        }
        if (inline) {
          window.location.replace(window.location.pathname + window.location.search)
          return true
        }
        window.location.href = lobby.href
        return true
      }
      await joinAdventure({ settingId: lobby.settingId, adventurePlanId: lobby.planId, adventureId: lobby.adventureId, characterId: saved.characterId })
      return true
    } finally {
      setBusy(false)
    }
  }

  const creator = (
    <HeroCreator
      options={creation.options}
      adventure={
        creation.adventure && (creation.adventure.hooks?.length || creation.adventure.hookPrompt)
          ? { id: creation.adventure.planId, hooks: creation.adventure.hooks ?? [], hookPrompt: creation.adventure.hookPrompt }
          : undefined
      }
      figures={false}
      artNote={lobby?.hosted && lobby.art ? playerArtNote(lobby.art.portrait, lobby.art.figure) : undefined}
      inline={inline}
      saveLabel={lobby ? "Join Adventure" : "Save Hero"}
      savingLabel={lobby ? "Joining…" : undefined}
      busy={busy}
      onGenerate={onGenerate}
      onDraft={onDraft}
      onSave={onSave}
      onClose={leave}
      back={back}
    />
  )

  if (inline) return creator

  return <div className="relative z-10 min-h-screen">{creator}</div>
}
