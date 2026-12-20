import type { Ask } from "@d20/gm-core/ask"
import { type HeroFigureRef, resolveHeroFigureMap } from "@d20/gm-core/host/figures"
import { isParallelExploration, type ModeCharacter, type SpotlightMode } from "@d20/gm-core/sheet/encounter-mode"
import { useCallback, useEffect, useRef } from "react"
import type { HostedJob } from "../runtime/host-commands"
import type { Save } from "../runtime/store"
import type { FigureArt } from "./figures"

// Hosted games keep their state on the website. The play view reads them as a save with the turns visible to this seat,
// no local dice or walks, and the GM busy while a job for this turn waits or runs.

type Hosted = {
  adventure: Record<string, unknown> & { _id: string; title: string; settingId: string; planId: string; ownerId: string; playerIds: string[]; status?: string }
  turn: (Save["turns"][number] & Record<string, unknown>) | null
  turns?: (Save["turns"][number] & Record<string, unknown>)[]
  answers?: { _id: string; status: string; answer?: string }[]
  jobs: (Pick<HostedJob, "_id" | "turnId" | "kind" | "status" | "error" | "suggestions"> & Partial<Pick<HostedJob, "characterId" | "target">>)[]
}

/** Guests' heroes the host's image CLI has painted, by hero id, as paths on the site. */
export const hostedArt = (state: Pick<Hosted, "adventure">) => (state.adventure.host as { art?: Record<string, FigureArt> } | undefined)?.art ?? {}

/** Heroes' 3D figures assigned for this hosted table, by hero id. */
export const hostedFigures = (state: Pick<Hosted, "adventure">) =>
  resolveHeroFigureMap((state.adventure.host as { figures?: Record<string, HeroFigureRef> } | undefined)?.figures)

export function hostedSave(state: Hosted): Save | null {
  const { adventure, turn } = state
  if (!turn) return null
  const heroFigures = hostedFigures(state)
  const turns = state.turns?.length
    ? state.turns.some((t) => t._id === turn._id)
      ? state.turns
      : [...state.turns, turn]
    : [turn]
  return {
    version: 1,
    provider: "host",
    adventure: {
      ...adventure,
      currentTurnId: turn._id,
      currentEncounterId: turn.encounterId,
      status: adventure.status === "completed" ? "completed" : "active",
      discoveries: (adventure.discoveries as unknown[]) ?? [],
      entityUpdates: (adventure.entityUpdates as unknown[]) ?? [],
      openThreads: (adventure.openThreads as { id: string }[]) ?? [],
      resolvedThreadIds: (adventure.resolvedThreadIds as string[]) ?? [],
      adventureSummaryMarkdown: (adventure.adventureSummaryMarkdown as string) ?? "",
    },
    turns,
    rolls: {},
    painted: Object.keys(hostedArt(state)),
    ...(Object.keys(heroFigures).length ? { heroFigures } : {}),
  }
}

/** The heroes a player plays at a hosted table: theirs, and not AI companions. */
export function myHeroIds(turn: { characters: readonly unknown[] } | null | undefined, userId: string | undefined): Set<string> {
  const mine = (c: unknown) => {
    const hero = c as { id: string; type?: string; userId?: string; controlledBy?: string }
    return hero.type === "pc" && !!userId && hero.userId === userId && hero.controlledBy !== "ai"
  }
  return new Set((turn?.characters ?? []).filter(mine).map((c) => (c as { id: string }).id))
}

/**
 * Whether the host's GM has an action to resolve for the current turn, and the latest failure since its last success.
 * Suggested replies do not count. In parallel exploration with `mine` given, only this player's heroes' jobs and the
 * round's own (`continue`, `react`) hold them up, and `queuedBehind` names the target their action waits on behind
 * another hero's.
 */
export function hostedWork(state: Hosted, mine?: ReadonlySet<string>) {
  // Arrival jobs are written before the first turn, for no turn.
  const current = state.jobs.filter((j) => state.turn && j.turnId === state.turn._id && j.kind !== "suggest")
  const parallel =
    !!mine?.size && !!state.turn && isParallelExploration({ mode: state.turn.mode, characters: state.turn.characters as unknown as ModeCharacter[] }, state.adventure.spotlight as SpotlightMode | undefined)
  const ours = (j: (typeof current)[number]) => j.kind === "continue" || j.kind === "react" || (!!j.characterId && !!mine?.has(j.characterId))
  const relevant = parallel ? current.filter(ours) : current
  const busy = relevant.some((j) => j.status === "queued" || j.status === "running")
  // Jobs come newest first. A failure counts until a later job for the turn succeeds.
  const latest = relevant.find((j) => j.status === "done" || j.status === "failed")
  const waiting = parallel ? current.find((j) => j.status === "queued" && j.characterId && mine?.has(j.characterId) && j.target) : undefined
  const ahead = waiting && current.find((j) => j !== waiting && (j.status === "running" || j.status === "queued") && j.target?.id === waiting.target?.id && !mine?.has(j.characterId ?? ""))
  return {
    busy,
    failed: latest?.status === "failed" ? { id: latest._id, error: latest.error ?? "The GM could not finish that action." } : null,
    ...(ahead && waiting?.target ? { queuedBehind: { targetLabel: waiting.target.label } } : {}),
  }
}

/** Any GM job queued or under way, suggested replies included, which a poll of the game keeps pace with. */
export function hostedPending(state: Hosted) {
  return state.answers?.some(a => a.status === "queued" || a.status === "running") || state.jobs.some((j) => j.status === "queued" || j.status === "running")
}

type Suggestions = NonNullable<HostedJob["suggestions"]>
/**
 * Suggested replies in a hosted game: the host's GM writes them as a job. `queue` asks for the job and answers with
 * its id, and the replies come with a later poll of the game. None are offered if the job fails or takes too long.
 */
export function useHostedSuggest(state: Hosted | null, queue: (turnId: string, characterId: string) => Promise<string | undefined>) {
  const waiting = useRef(new Map<string, (list: Suggestions, error?: string) => void>())
  const queueRef = useRef(queue)
  queueRef.current = queue
  useEffect(() => {
    for (const job of state?.jobs ?? []) {
      if (job.status === "done" || job.status === "failed") waiting.current.get(job._id)?.(job.suggestions ?? [], job.error)
    }
  }, [state])
  return useCallback(async (turnId: string, characterId: string) => {
    const jobId = await queueRef.current(turnId, characterId)
    if (!jobId) return []
    return new Promise<Suggestions>((resolve, reject) => {
      const done = (list: Suggestions, error?: string) => {
        clearTimeout(timer)
        waiting.current.delete(jobId)
        if (error) reject(new Error(error))
        else resolve(list)
      }
      const timer = setTimeout(() => done([]), 60_000)
      waiting.current.set(jobId, done)
    })
  }, [])
}

// Private answers arrive with this viewer’s snapshot, never via the shared job or chat list.
// The snapshot may arrive before the queue call returns its id.
export function useHostedAsk(state: Hosted | null, queue: (...args: Parameters<Ask>) => Promise<string | undefined>): Ask {
  const waiting = useRef(new Map<string, (value?: string) => void>())
  const latest = useRef(state)
  const deliver = () => {
    for (const result of latest.current?.answers ?? []) {
      if (result.status === "done" || result.status === "failed") waiting.current.get(result._id)?.(result.answer)
    }
  }
  useEffect(() => {
    latest.current = state
    deliver()
  }, [state])
  useEffect(() => () => {
    for (const done of waiting.current.values()) done()
  }, [state?.adventure._id, state?.turn?._id])
  return async (...args) => {
    const id = await queue(...args)
    if (!id || latest.current?.turn?._id !== args[0]) throw new Error("Question unavailable.")
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => done(), 90000)
      const done = (answer?: string) => {
        clearTimeout(timer)
        waiting.current.delete(id)
        if (answer) resolve(answer)
        else reject(new Error("Question unavailable."))
      }
      waiting.current.set(id, done)
      deliver()
    })
  }
}
