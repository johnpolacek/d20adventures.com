import type { Ask } from "@d20/gm-core/ask"
import { type HeroFigureRef, resolveHeroFigureMap } from "@d20/gm-core/host/figures"
import { isParallelExploration, type ModeCharacter, type SpotlightMode } from "@d20/gm-core/sheet/encounter-mode"
import { useCallback, useEffect, useRef, useState } from "react"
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
  const answers = useAnswers<Suggestions>(state, () => (state?.jobs ?? []).map((j) => ({ id: j._id, status: j.status, value: j.suggestions, error: j.error })))
  const turn = useRef(state?.turn?._id)
  turn.current = state?.turn?._id
  const queueRef = useRef(queue)
  queueRef.current = queue
  return useCallback(
    async (turnId: string, characterId: string) => {
      const jobId = await queueRef.current(turnId, characterId)
      if (!jobId || turn.current !== turnId) return []
      const { value, error } = await answers.wait(jobId, 60_000)
      if (error) throw new Error(error)
      return value ?? []
    },
    [answers]
  )
}

// Private answers arrive with this viewer’s snapshot, never via the shared job or chat list.
export function useHostedAsk(state: Hosted | null, queue: (...args: Parameters<Ask>) => Promise<string | undefined>): Ask {
  const answers = useAnswers<string>(state, () => (state?.answers ?? []).map((a) => ({ id: a._id, status: a.status, value: a.answer })))
  const turn = useRef(state?.turn?._id)
  turn.current = state?.turn?._id
  return async (...args) => {
    const id = await queue(...args)
    const { value } = !id || turn.current !== args[0] ? {} : await answers.wait(id, 90_000)
    if (!value) throw new Error("Question unavailable.")
    return value
  }
}

type Finished<T> = { value?: T; error?: string }

/**
 * Answers asked of the GM as jobs, which come with a later snapshot of the game. A snapshot may bring the answer before
 * the call that asked for it has returned the job's id, so the newest one is kept to look in.
 */
export class JobAnswers<T> {
  private waiting = new Map<string, (answer: Finished<T>) => void>()
  private finished = new Map<string, Finished<T>>()
  private open = true

  /** Takes the jobs of the newest snapshot, and hands each finished one to whoever waits on it. */
  show(jobs: ({ id: string; status: string } & Finished<T>)[]) {
    this.finished = new Map(jobs.filter((j) => j.status === "done" || j.status === "failed").map(({ id, value, error }) => [id, { value, error }]))
    for (const [id, answer] of this.finished) this.waiting.get(id)?.(answer)
  }

  /** The answer of the job `id`. An empty one once `ms` have passed, or the turn or the game it was asked in is over. */
  wait(id: string, ms: number): Promise<Finished<T>> {
    const answer = this.finished.get(id)
    if (answer || !this.open) return Promise.resolve(answer ?? {})
    return new Promise((resolve) => {
      const done = (answer: Finished<T>) => {
        clearTimeout(timer)
        this.waiting.delete(id)
        resolve(answer)
      }
      const timer = setTimeout(() => done({}), ms)
      this.waiting.set(id, done)
    })
  }

  start() {
    this.open = true
  }

  /** Lets go of everyone waiting, with nothing. */
  stop() {
    this.open = false
    for (const done of [...this.waiting.values()]) done({})
  }
}

function useAnswers<T>(state: Hosted | null, jobs: () => Parameters<JobAnswers<T>["show"]>[0]): JobAnswers<T> {
  const [answers] = useState(() => new JobAnswers<T>())
  useEffect(() => {
    answers.show(jobs())
  }, [state])
  useEffect(() => {
    answers.start()
    return () => answers.stop()
  }, [state?.adventure._id, state?.turn?._id])
  return answers
}
