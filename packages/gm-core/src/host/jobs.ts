// Pure hosted GM job scheduler and paint upload protocol helpers.
// Zero-import and ES2021-safe so both Convex (relative import) and Next/server code (@d20/gm-core/host/jobs)
// share one source of truth.

/** A job the host's app claimed but never finished, because it quit or crashed, is given up after this long. */
export const ABANDONED_MS = 10 * 60 * 1000

/** The three pictures a paint job uploads before the hero's sheet is updated. */
export const ART_KINDS = ["front", "back", "portrait"] as const
export type ArtKind = (typeof ART_KINDS)[number]

export const isArtKind = (value: unknown): value is ArtKind =>
  typeof value === "string" && (ART_KINDS as readonly string[]).includes(value)

/** Appends an uploaded art kind without duplicates. */
export function recordUploadedArt(uploaded: readonly ArtKind[] | null | undefined, kind: ArtKind): ArtKind[] {
  const existing = uploaded ?? []
  return existing.includes(kind) ? [...existing] : [...existing, kind]
}

/** Which art kinds are still missing for a paint job to complete. */
export function missingArtKinds(uploaded: readonly string[] | null | undefined): ArtKind[] {
  return ART_KINDS.filter((kind) => !uploaded?.includes(kind))
}

/** Whether all three art kinds (`front`, `back`, `portrait`) have been uploaded. */
export function hasAllArtKinds(uploaded: readonly string[] | null | undefined): boolean {
  return missingArtKinds(uploaded).length === 0
}

export type GmJobKind = "reply" | "roll" | "continue" | "suggest" | "ask" | "skip" | "arrival" | "paint" | "figure" | "react" | "heroIdea" | "step"

/** Visual-asset jobs (`paint` standees and `figure` 3D builds) run on the slow background lane beside gameplay. */
export const isAssetJob = (kind: GmJobKind): boolean => kind === "paint" || kind === "figure"

export type SchedulableJob = {
  _id: string
  kind: GmJobKind
  createdAt: number
  startedAt?: number
  /** Updated periodically by long-running jobs (e.g. 3D sculpts) so they are not marked abandoned mid-build. */
  heartbeatAt?: number
}

/** How many gameplay jobs may run at once in parallel exploration, bounding memory and CLI processes on the host. */
export const MAX_PARALLEL_EXPLORATION = 3

/**
 * Where a gameplay job runs in parallel exploration. An `exclusive` job runs alone. Otherwise it may run beside others
 * whose `keys` it does not share: its hero, and the target it was clicked on or is rolling against.
 */
export type JobLane = { exclusive: true } | { exclusive: false; keys: string[] }

export type LaneTarget = { id: string; kind: string }
export type LaneJob = { kind: GmJobKind; characterId?: string; target?: LaneTarget | null; encounterId?: string }

/**
 * The lane of a gameplay job in parallel exploration.
 * - `continue` and `react` play the round on, and an exit can end the encounter: both run alone.
 * - While a focus moment is still gathering the party (`gathering`), replies and rolls run alone too, in order.
 * - A reply clicked on an NPC, prop or place locks that target, so two heroes on one target queue. A typed reply with
 *   no target locks nothing here: what it names is only known once the GM reads it.
 * - A roll locks the target its hero is rolling against (`rollTarget`).
 * - A skip writes no story, a suggest writes nothing, and a step is made with no GM, so none locks a target.
 * Every job also locks its hero, so one hero's jobs never overlap.
 */
export function jobLane(job: LaneJob, ctx: { gathering: boolean; rollTarget?: (characterId: string) => LaneTarget | null | undefined; splitParty?: boolean }): JobLane {
  // When the party is split across different encounters, lock at the encounter level so sub-groups
  // in Encounter A and Encounter B execute independently without deadlocking each other (Phase 4.3).
  const scenePrefix = ctx.splitParty && job.encounterId ? `scene:${job.encounterId}:` : ""
  if (job.kind !== "reply" && job.kind !== "roll" && job.kind !== "skip" && job.kind !== "step" && job.kind !== "suggest") {
    return ctx.splitParty && job.encounterId ? { exclusive: false, keys: [`scene:${job.encounterId}`] } : { exclusive: true }
  }
  if ((job.kind === "reply" || job.kind === "roll") && ctx.gathering) {
    return ctx.splitParty && job.encounterId ? { exclusive: false, keys: [`scene:${job.encounterId}`] } : { exclusive: true }
  }
  if (job.kind === "reply" && job.target?.kind === "exit") {
    return ctx.splitParty && job.encounterId ? { exclusive: false, keys: [`scene:${job.encounterId}`] } : { exclusive: true }
  }
  const keys = job.characterId ? [`hero:${job.characterId}`] : []
  const target = job.kind === "reply" ? job.target : job.kind === "roll" && job.characterId ? ctx.rollTarget?.(job.characterId) : undefined
  if (target) keys.push(`${scenePrefix}${target.kind}:${target.id}`)
  return { exclusive: false, keys }
}

/** A reply and a pass each take a hero's one beat in a turn. */
const takesBeat = (kind: GmJobKind): boolean => kind === "reply" || kind === "skip"

type TurnJob = { kind: GmJobKind; turnId?: string; characterId?: string }

/**
 * The hero's beat for the turn already waiting or running, if `job` would take it a second time: a pass queued behind
 * a reply, or a reply behind a pass. A roll answers the roll a reply asked for, and a suggest or reaction takes no beat.
 */
export function beatOnItsWay<T extends TurnJob>(active: readonly T[], job: TurnJob): T | undefined {
  if (!takesBeat(job.kind) || !job.characterId) return undefined
  return active.find((j) => takesBeat(j.kind) && j.turnId === job.turnId && j.characterId === job.characterId)
}

/**
 * Queued jobs that can no longer be played: asked in a turn the game has left, or in a game that has ended. Jobs asked
 * in no turn (an arrival, a paint, a figure, a hero idea) are never stale.
 */
export function staleJobs<T extends { turnId?: string }>(queued: readonly T[], game: { currentTurnId?: string; ended: boolean }): T[] {
  return queued.filter((j) => j.turnId !== undefined && (game.ended || j.turnId !== game.currentTurnId))
}

/**
 * Pure 3-lane scheduler for hosted GM jobs:
 * - Any running job whose last heartbeat (or start) is older than `ABANDONED_MS` is marked abandoned and freed.
 * - At most 1 gameplay job and 1 background visual-asset job (`paint` or `figure`) may run at once.
 * - While a gameplay job is still active, no new job (including `paint` / `figure`) is claimed.
 * - Priority among queued jobs (assumed ordered oldest-first):
 *   1. Player/GM actions (`reply`, `roll`, `continue`, `skip`, `step`, `arrival`, `react`, `heroIdea`)
 *   2. Suggested replies (`suggest`)
 *   3. Visual-asset jobs (`paint`, `figure`), only if no asset job is already running.
 *
 * With `parallel` (the current turn is parallel exploration), gameplay jobs run side by side by lane (`jobLane`):
 * - Up to `MAX_PARALLEL_EXPLORATION` at once, none while an exclusive one runs, and an exclusive one only once all
 *   others are done. A queued exclusive job holds back every action queued after it, so the round can end.
 * - A job whose keys meet a running job's, or an earlier queued job's, waits: each target is first come, first served.
 * - A suggest neither waits on gameplay nor holds it up, one at a time. It waits while an exclusive job runs, since that
 *   job may play the round on and leave the turn it was asked in.
 */
export function selectNextJob<T extends SchedulableJob>(
  running: readonly T[],
  queued: readonly T[],
  now: number,
  parallel?: { lane: (job: T) => JobLane; max?: number }
): { abandoned: T[]; next: T | null } {
  const abandoned: T[] = []
  let asking = false
  let assetRunning = false
  let gameplayRunning = false
  const live: T[] = []

  for (const job of running) {
    const aliveAt = job.heartbeatAt ?? job.startedAt ?? job.createdAt
    if (now - aliveAt >= ABANDONED_MS) {
      abandoned.push(job)
    } else if (job.kind === "ask") {
      asking = true
    } else if (isAssetJob(job.kind)) {
      assetRunning = true
    } else {
      gameplayRunning = true
      live.push(job)
    }
  }

  // A private question reads a snapshot. One can run beside play, never locking a hero.
  const question = asking ? undefined : queued.find(j => j.kind === "ask")
  queued = queued.filter(j => j.kind !== "ask")
  const asset = () => (assetRunning ? undefined : queued.find((j) => isAssetJob(j.kind)))

  if (parallel) {
    const max = parallel.max ?? MAX_PARALLEL_EXPLORATION
    const actions = live.filter((j) => j.kind !== "suggest")
    const lanes = actions.map(parallel.lane)
    const exclusiveRunning = lanes.some((l) => l.exclusive)
    const held = new Set(lanes.flatMap((l) => (l.exclusive ? [] : l.keys)))
    let next: T | undefined
    if (!exclusiveRunning) {
      for (const job of queued) {
        if (job.kind === "suggest" || isAssetJob(job.kind)) continue
        const lane = parallel.lane(job)
        if (lane.exclusive) {
          if (actions.length === 0) next = job
          break
        }
        const free = lane.keys.every((key) => !held.has(key))
        for (const key of lane.keys) held.add(key)
        if (free && actions.length < max) {
          next = job
          break
        }
      }
    }
    if (!next && !exclusiveRunning && !live.some((j) => j.kind === "suggest")) next = queued.find((j) => j.kind === "suggest")
    // An asset job waits for the GM to be free, as without parallel lanes.
    if (!next) next = question ?? (!gameplayRunning ? asset() : undefined)
    return { abandoned, next: next ?? null }
  }

  if (gameplayRunning) return { abandoned, next: question ?? null }

  const next = queued.find((j) => j.kind !== "suggest" && !isAssetJob(j.kind)) ?? queued.find((j) => j.kind === "suggest") ?? question ?? asset() ?? null

  return { abandoned, next }
}
