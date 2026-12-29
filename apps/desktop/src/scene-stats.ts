import type { PlaytestEvent } from "@d20/gm-core/telemetry"
import type { Stage } from "@d20/stage"
import { type PaceStats, watchLoad } from "@d20/stage/frame-pace"
import { useEffect, useRef } from "react"

// How each scene loads and runs on this computer, for players who share gameplay stats (playtesting.ts). A scene's load
// is sent as it first shows. How smoothly it ran is sent as the player leaves it, or as the session ends.

type DataOf<T extends PlaytestEvent["type"]> = Extract<PlaytestEvent, { type: T }>["data"]
export type SceneLoaded = DataOf<"scene_loaded">
export type ScenePlayed = DataOf<"scene_played">
type Sink = { loaded: (data: SceneLoaded) => void; played: (data: ScenePlayed) => void }
type Shown = { encounterId: string; stage: Pick<Stage, "framePace" | "stats">; loaded?: SceneLoaded }

// A glimpse says nothing about how a scene runs.
const LEAST_SECONDS = 5

let shown: Shown | null = null
let sink: Sink | null = null

function sendPlayed() {
  if (!shown || !sink) return
  const pace = shown.stage.framePace.take()
  if (pace.seconds < LEAST_SECONDS) return
  const { resolutionScale, tier } = shown.stage.stats()
  sink.played({ encounterId: shown.encounterId, seconds: pace.seconds, fps: pace.fps, freezes: pace.freezes, longestFreezeMs: pace.longestMs, resolutionScale, graphicsTier: tier })
}

/** A session has begun in this encounter. Its scene may have been built already, behind the home screen. */
export function startSceneStats(encounterId: string, to: Sink) {
  sink = to
  if (shown?.encounterId !== encounterId) shown = null
  if (!shown) return
  // The frames drawn behind the home screen are not play.
  shown.stage.framePace.take()
  if (shown.loaded) sink.loaded(shown.loaded)
  shown.loaded = undefined
}

export function stopSceneStats() {
  sendPlayed()
  sink = null
}

export function showScene(next: Shown) {
  shown = next
  if (!sink || !shown.loaded) return
  sink.loaded(shown.loaded)
  shown.loaded = undefined
}

export function leaveScene(stage: Shown["stage"]) {
  if (shown?.stage !== stage) return
  sendPlayed()
  shown = null
}

type Load = { encounterId: string; from: number; waitMs: number; downloadedAt?: number; hidden: boolean; pace?: PaceStats }

/** Times the scene on its way and counts the frames of the one on screen. `encounterId` is undefined outside a game. */
export function useSceneStats({ encounterId, loading, downloading, stage }: { encounterId: string | undefined; loading: boolean; downloading: boolean; stage: Stage | null }) {
  const current = useRef<Load | null>(null)
  useEffect(() => {
    if (!loading || !encounterId) return
    const load: Load = { encounterId, from: performance.now(), waitMs: 0, hidden: document.hidden }
    current.current = load
    const stop = watchLoad()
    // Nothing is drawn while the window is hidden, so a load spent there was no wait.
    const hide = () => {
      if (document.hidden) load.hidden = true
    }
    document.addEventListener("visibilitychange", hide)
    return () => {
      document.removeEventListener("visibilitychange", hide)
      load.waitMs = performance.now() - load.from
      load.pace = stop()
    }
  }, [loading, encounterId])
  useEffect(() => {
    if (!downloading && current.current) current.current.downloadedAt = performance.now()
  }, [downloading])
  useEffect(() => {
    if (!stage || !encounterId) return
    const load = current.current
    current.current = null
    const timed = load?.encounterId === encounterId && load.pace && !load.hidden
    showScene({
      encounterId,
      stage,
      loaded: timed
        ? {
            encounterId,
            waitMs: Math.round(load.waitMs),
            downloadMs: Math.round((load.downloadedAt ?? load.from) - load.from),
            longestFreezeMs: load.pace!.longestMs,
            graphicsTier: stage.stats().tier,
          }
        : undefined,
    })
    return () => leaveScene(stage)
  }, [stage])
}
