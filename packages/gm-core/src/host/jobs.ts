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

export type GmJobKind = "reply" | "roll" | "continue" | "suggest" | "skip" | "arrival" | "paint" | "figure" | "react" | "heroIdea"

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

/**
 * Pure 3-lane scheduler for hosted GM jobs:
 * - Any running job whose last heartbeat (or start) is older than `ABANDONED_MS` is marked abandoned and freed.
 * - At most 1 gameplay job and 1 background visual-asset job (`paint` or `figure`) may run at once.
 * - While a gameplay job is still active, no new job (including `paint` / `figure`) is claimed.
 * - Priority among queued jobs (assumed ordered oldest-first):
 *   1. Player/GM actions (`reply`, `roll`, `continue`, `skip`, `arrival`, `react`, `heroIdea`)
 *   2. Suggested replies (`suggest`)
 *   3. Visual-asset jobs (`paint`, `figure`), only if no asset job is already running.
 */
export function selectNextJob<T extends SchedulableJob>(
  running: readonly T[],
  queued: readonly T[],
  now: number
): { abandoned: T[]; next: T | null } {
  const abandoned: T[] = []
  let assetRunning = false
  let gameplayRunning = false

  for (const job of running) {
    const aliveAt = job.heartbeatAt ?? job.startedAt ?? job.createdAt
    if (now - aliveAt >= ABANDONED_MS) {
      abandoned.push(job)
    } else if (isAssetJob(job.kind)) {
      assetRunning = true
    } else {
      gameplayRunning = true
    }
  }

  if (gameplayRunning) return { abandoned, next: null }

  const next =
    queued.find((j) => j.kind !== "suggest" && !isAssetJob(j.kind)) ??
    queued.find((j) => j.kind === "suggest") ??
    (assetRunning ? undefined : queued.find((j) => isAssetJob(j.kind))) ??
    null

  return { abandoned, next }
}
