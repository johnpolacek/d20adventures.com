"use client"

import type { Flags, Stage, TierName, VRLoadingSanctuary } from "@d20/stage"
import { type RefObject, useCallback, useEffect, useRef, useState } from "react"

export type StageBuildState =
  | { kind: "idle" }
  | { kind: "building"; status: string }
  | { kind: "ready"; stage: Stage }
  | { kind: "error"; message: string }

export interface CoverCanvasLike {
  style: { transition: string; opacity: string }
  width?: number
  height?: number
  remove: () => void
}

export type CoverState<T extends CoverCanvasLike = HTMLCanvasElement> =
  | { kind: "none" }
  | { kind: "holding"; canvas: T }
  | { kind: "fading"; canvas: T; timer: ReturnType<typeof setTimeout> }

function releaseCanvas(canvas: CoverCanvasLike): void {
  if (typeof canvas.width === "number") canvas.width = 0
  if (typeof canvas.height === "number") canvas.height = 0
  canvas.remove()
}

export class CoverController<T extends CoverCanvasLike = HTMLCanvasElement> {
  private _state: CoverState<T> = { kind: "none" }

  constructor(private readonly fadeMs = 400) {}

  get state(): CoverState<T> {
    return this._state
  }

  get hasCover(): boolean {
    return this._state.kind === "holding"
  }

  hold(canvas: T): void {
    if (this._state.kind === "fading") {
      clearTimeout(this._state.timer)
      releaseCanvas(this._state.canvas)
    } else if (this._state.kind === "holding") {
      releaseCanvas(this._state.canvas)
    }
    this._state = { kind: "holding", canvas }
  }

  lift(fade: boolean): void {
    if (this._state.kind === "none") return
    if (this._state.kind === "fading") {
      if (!fade) {
        clearTimeout(this._state.timer)
        releaseCanvas(this._state.canvas)
        this._state = { kind: "none" }
      }
      return
    }
    const { canvas } = this._state
    if (!fade) {
      releaseCanvas(canvas)
      this._state = { kind: "none" }
      return
    }
    canvas.style.transition = "opacity 350ms ease"
    canvas.style.opacity = "0"
    const timer = setTimeout(() => {
      releaseCanvas(canvas)
      if (this._state.kind === "fading" && this._state.canvas === canvas) {
        this._state = { kind: "none" }
      }
    }, this.fadeMs)
    this._state = { kind: "fading", canvas, timer }
  }

  dispose(): void {
    if (this._state.kind === "fading") {
      clearTimeout(this._state.timer)
      releaseCanvas(this._state.canvas)
    } else if (this._state.kind === "holding") {
      releaseCanvas(this._state.canvas)
    }
    this._state = { kind: "none" }
  }
}

/** The built looks a game plays its sets in. The app passes asset-library/play.ts, since that is not in this package. */
export interface PlayLooks<L> {
  playedLook: (set: string | undefined) => L | null
  builtPlay: (
    set: unknown,
    staging: unknown,
    look: L,
    opts?: { tier?: TierName | "auto" }
  ) => Promise<{ set: unknown; staging: unknown; flags: Partial<Flags>; cards: string[]; dress: (stage: Stage) => Promise<() => void> } | null>
}

export interface StageOptions<L> {
  set: unknown
  staging?: unknown
  tier?: TierName | "auto"
  flags?: Partial<Flags>
  vr?: boolean
  /** Scene label shown in the VR Loading Sanctuary during a seamless VR scene transition. */
  vrLabel?: string
  /** Called when a new Stage finishes building while a VR session was handed over from the previous scene. */
  onVRResume?: (stage: Stage, session: XRSession) => void
  /** Called if the user manually leaves VR while inside the VR Loading Sanctuary. */
  onVREnd?: () => void
  /** Loads the built looks. Without it every set shows as painted. */
  play?: () => Promise<PlayLooks<L>>
}

// One stage builds at a time. A build cannot be stopped part way, so a scene that changes twice as a game opens (the
// old encounter's closing paragraphs, then the new one) built three stages at once, and the window dropped to 2 fps
// for ten seconds. Each build now waits for the last to finish, and one called off while it waited never starts.
let building: Promise<unknown> = Promise.resolve()

// Creates a Stage in `container` for a set (and optional staging) and disposes it on unmount. three.js loads inside the
// effect, so nothing WebGL touches the server bundle. A set the game plays as built is built from its look, with
// figures for its cast, in place of its paintings and cards.
// `hold` keeps the last picture up while there are no options because the next set is still on its way, such as while
// its files download, so the scene change never shows the new set before it is built and framed.
export function useStage<L>(container: RefObject<HTMLDivElement | null>, opts: StageOptions<L> | null, hold = false) {
  const stageRef = useRef<Stage | null>(null)
  const [state, setState] = useState<StageBuildState>({ kind: "idle" })
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  // The last picture of the stage being replaced, held over the container until the next one is built, dressed and
  // framed. Without it the scene change shows black, then the new set before its trees are planted and before the
  // play screen has put the camera where the scene opens.
  const cover = useRef<CoverController | null>(null)
  if (!cover.current) cover.current = new CoverController()
  const sanctuaryRef = useRef<VRLoadingSanctuary | null>(null)
  const optsRef = useRef(opts)
  optsRef.current = opts

  useEffect(
    () => () => {
      cover.current?.dispose()
      sanctuaryRef.current?.dispose()
      sanctuaryRef.current = null
    },
    []
  )
  // No scene is coming, so a player waiting for one in the headset is let out of it.
  const leaveSanctuary = useCallback(() => {
    if (!sanctuaryRef.current) return
    sanctuaryRef.current.dispose()
    sanctuaryRef.current = null
    optsRef.current?.onVREnd?.()
  }, [])

  // With nothing to build and nothing to hold for, the old picture comes down. A change of hold alone never rebuilds
  // the stage.
  useEffect(() => {
    if (opts || hold) return
    cover.current?.lift(false)
    leaveSanctuary()
  }, [opts, hold, leaveSanctuary])

  useEffect(() => {
    const el = container.current
    if (!el || !opts) {
      setState({ kind: "idle" })
      return
    }
    let cancelled = false
    let created: Stage | null = null
    let offContextLost: (() => void) | null = null
    let offContextRestored: (() => void) | null = null
    // A new set starts clean: no error or status left over from the one it replaces.
    const setProgress = (status: string) => {
      if (sanctuaryRef.current?.active) sanctuaryRef.current.setStatus(status)
      if (!cancelled) setState({ kind: "building", status })
    }
    if (sanctuaryRef.current?.active && opts.vrLabel) {
      sanctuaryRef.current.setTitle(opts.vrLabel)
    }
    setState({ kind: "building", status: "Loading" })
    const before = building
    const build = (async () => {
      await before.catch(() => {})
      if (cancelled) return
      const [{ createStage }, play] = await Promise.all([import("@d20/stage"), opts.play?.()])
      if (cancelled) return
      const look = play?.playedLook((opts.staging as { set?: string } | undefined)?.set) ?? null
      const built = play && look ? await play.builtPlay(opts.set, opts.staging, look, { tier: opts.tier }) : null
      if (cancelled) return
      if (built?.cards.length) console.warn(`[stage] no figure for ${built.cards.join(", ")}: shown as a card`)
      const activeSanctuary = sanctuaryRef.current?.active ? sanctuaryRef.current : null
      const made = await createStage({
        container: el,
        set: built?.set ?? opts.set,
        staging: built?.staging ?? opts.staging,
        tier: opts.tier ?? "auto",
        vr: opts.vr,
        renderer: activeSanctuary?.lend(),
        flags: { ...built?.flags, ...opts.flags },
        onProgress: setProgress,
        dress: built
          ? async (stage) => {
              setProgress("Planting the wood")
              return built.dress(stage)
            }
          : undefined,
      }).catch((err) => {
        activeSanctuary?.giveBack()
        throw err
      })
      // Unseen until the play screen has placed the cast and framed the opening view.
      const canvas = made.canvas
      if (!activeSanctuary) canvas.style.opacity = "0"
      if (cancelled) {
        // The headset's picture belongs to the waiting room still, so the next scene can be built with it.
        made.dispose()
        activeSanctuary?.giveBack()
        return
      }
      created = made
      if (!activeSanctuary) await created.firstFrame
      if (cancelled) return
      if (activeSanctuary) {
        created.keepRenderer()
        // They may have taken the headset off while it was built. The stage then shows on the page.
        if (activeSanctuary.active) {
          const session = activeSanctuary.handOn()
          sanctuaryRef.current = null
          optsRef.current?.onVRResume?.(created, session)
        }
      }
      const liveStage = created
      offContextLost = liveStage.on("contextLost", ({ reason }) => {
        if (cancelled) return
        cover.current?.lift(false)
        setState({ kind: "error", message: reason })
      })
      offContextRestored = liveStage.on("contextRestored", () => {
        // The old stage cannot draw again, so a new one is built in its place.
        if (!cancelled) retry()
      })
      stageRef.current = created
      setState({ kind: "ready", stage: created })
      ;(window as unknown as { __stage?: Stage }).__stage = created
      // The play screen places the cast and frames the opening view as it takes the stage. A few frames on, that is
      // drawn, and the old picture fades off it.
      // A headset draws no page frames while it shows a scene, and the next build waits on this one, so a timer stands in.
      for (let i = 0; i < 4 && !cancelled; i++)
        await new Promise<void>((r) => {
          requestAnimationFrame(() => r())
          setTimeout(r, 100)
        })
      if (cancelled) return
      // Under a held picture the stage is simply there as the picture fades off it. On black it fades up itself.
      if (!cover.current?.hasCover) canvas.style.transition = "opacity 350ms ease"
      canvas.style.opacity = ""
      cover.current?.lift(true)
    })().catch((err) => {
      console.error(err)
      if (!cancelled) {
        cover.current?.lift(false)
        leaveSanctuary()
        setState({ kind: "error", message: err instanceof Error ? err.message : String(err) })
      }
    })
    building = build
    return () => {
      cancelled = true
      offContextLost?.()
      offContextRestored?.()
      // If currently in VR, hand off the WebGLRenderer & XRSession to the VR Loading Sanctuary so the player stays in VR!
      if (created?.inVR && el.isConnected) {
        const sanctuary = created.handoffVR(optsRef.current?.vrLabel ?? "Next Scene", () => {
          sanctuaryRef.current = null
          optsRef.current?.onVREnd?.()
        })
        if (sanctuary) sanctuaryRef.current = sanctuary
      }
      // Leave the stage's last picture up while the next one loads (flat screen only).
      if (created && !created.lostContext && !sanctuaryRef.current && !cover.current?.hasCover && el.isConnected) {
        try {
          const still = created.picture()
          still.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none"
          el.appendChild(still)
          cover.current?.hold(still)
        } catch {
          // A stage that cannot draw any more is simply taken down.
        }
      }
      created?.dispose()
      stageRef.current = null
      setState({ kind: "idle" })
      const w = window as unknown as { __stage?: Stage }
      if (w.__stage === created) delete w.__stage
    }
  }, [container, opts, attempt, retry, leaveSanctuary])

  const stage = state.kind === "ready" ? state.stage : null
  const status = state.kind === "building" ? state.status : "Loading"
  const error = state.kind === "error" ? state.message : null
  return { stage, stageRef, status, error, state, retry }
}
