"use client"

// What a player is shown about the narrator's voice beyond its on and off: the offer of it, and how a voice that has
// to be downloaded is coming along. The website's own narrator is such a voice (sound/narrator-web.ts), so this is
// where a solo web player hears of it. The desktop app's ships with it and a guest's is the host's, and they are shown
// only a narrator that failed.

import type { ReactNode } from "react"
import type { NarratorSetup } from "../sound/use-narrator"
import { cn, type MotionProps } from "../utils"
import { eyebrow, Pill, panel } from "./hud"

/** The voice in a few words, by the story's heading or in a setting: a download as it runs, and a narrator that failed,
 * which would otherwise only be silent. Null when there is nothing to say. */
export function narratorStatusText(setup: NarratorSetup): string | null {
  if (setup.phase === "failed") return "Narrator Failed"
  if (!setup.download) return null
  if (setup.phase === "downloading") return `Downloading Voice · ${Math.round((setup.download.share ?? 0) * 100)}%`
  if (setup.phase === "preparing") return "Preparing Voice…"
  if (setup.phase === "ready" && setup.fresh) return "Narrator Ready"
  return null
}

const FAILED = { load: "The voice did not finish downloading.", stall: "The narrator stopped answering." }

// The download's bar: how much has come in, or a slow pulse while the graphics card is made ready.
function VoiceBar({ share }: { share: number | null }) {
  return (
    <div
      className="mt-1.5 h-[3px] w-full overflow-hidden bg-foreground/15"
      role="progressbar"
      aria-label="Voice download"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={share === null ? undefined : Math.round(share * 100)}
    >
      <div className={cn("h-full bg-accent", share === null ? "w-full animate-pulse" : "transition-[width] duration-500 ease-out")} style={share === null ? undefined : { width: `${Math.round(share * 100)}%` }} />
    </div>
  )
}

/** Under the narrator's setting: what picking a voice costs, the download as it runs, and what went wrong. */
export function NarratorStatus({ setup, onRetry, onOff, className }: { setup: NarratorSetup; onRetry: () => void; onOff: () => void; className?: string }) {
  const d = setup.download
  const status = narratorStatusText(setup)
  const note = (text: string, tone = "text-muted-foreground") => <p className={cn("text-2xs leading-snug", tone)}>{text}</p>
  let body: ReactNode = null
  if (setup.phase === "failed") {
    body = (
      <>
        {note(d ? FAILED[setup.failure ?? "load"] : "The narrator could not start.", "text-roll-failure")}
        <div className="mt-2 flex gap-2">
          <Pill variant="primary" onClick={onRetry}>
            Try Again
          </Pill>
          <Pill onClick={onOff}>Turn Off</Pill>
        </div>
      </>
    )
  } else if (!d) {
    return null
  } else if (setup.phase === "unsupported") {
    body = note("This browser cannot run the narrator. Try Chrome or Edge on a computer, or play in the desktop app, where the narrator is built in.")
  } else if (setup.phase === "off") {
    if (d.cached) return null
    body = note(`Picking a voice starts a one-time ${d.megabytes} MB download${d.metered ? ", which counts against mobile data" : ""}. It then runs on your own device.`)
  } else if (status) {
    body = (
      <>
        <p className="font-sans text-2xs tracking-wide text-accent">{status}</p>
        {setup.phase !== "ready" && <VoiceBar share={setup.phase === "downloading" ? (d.share ?? 0) : null} />}
        {setup.phase === "downloading" && <div className="mt-1.5">{note("Keep playing. The narrator joins when it is ready.")}</div>}
        {setup.phase === "preparing" && <div className="mt-1.5">{note("A few seconds more.")}</div>}
      </>
    )
  } else {
    return null
  }
  return (
    <div className={className} role="status" aria-live="polite">
      {body}
    </div>
  )
}

/**
 * The offer of a narrator whose voice is a download. On the way into a game it sits on the loading screen, and the
 * game waits for an answer. From the story panel's speaker it opens over the scene. `waiting` is after Download Voice
 * on the way in: the download as it runs, with a way to start without it.
 */
export function NarratorOffer({
  setup,
  waiting = false,
  decline,
  onAccept,
  onDecline,
  onStart,
  onRetry,
  compact,
  className,
  ...motion
}: {
  setup: NarratorSetup
  waiting?: boolean
  // What the button that says no reads: "Play Without" on the way in, "Not Now" over a scene.
  decline: string
  onAccept: () => void
  onDecline: () => void
  onStart?: () => void
  onRetry: () => void
  compact?: boolean
} & MotionProps) {
  const d = setup.download
  if (!d) return null
  const failed = waiting && setup.phase === "failed"
  const status = waiting ? narratorStatusText(setup) : null
  return (
    <aside {...motion} role="status" aria-live="polite" className={cn(panel, "pointer-events-auto text-left", compact ? "w-[min(360px,calc(100%-24px))] p-3" : "w-[min(400px,calc(100%-40px))] p-4", className)}>
      <div className={eyebrow}>Narrator</div>
      <p className="mt-1 font-serif text-lg">Hear the Story Read Aloud</p>
      {failed ? (
        <p className="mt-1 text-sm text-roll-failure">{FAILED[setup.failure ?? "load"]}</p>
      ) : waiting ? (
        <div className="mt-2">
          <p className="font-sans text-2xs tracking-wide text-accent">{status ?? "Preparing Voice…"}</p>
          <VoiceBar share={setup.phase === "downloading" ? (d.share ?? 0) : null} />
          <p className="mt-2 text-sm text-muted-foreground">The story starts when the voice is ready.</p>
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          {d.cached
            ? "The narrator can read each part of the story to you. Its voice is already on this device."
            : `The narrator can read each part of the story to you. Its voice is a one-time ${d.megabytes} MB download, and then runs on your own device.`}
        </p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        {failed ? (
          <>
            <Pill onClick={onDecline}>{decline}</Pill>
            <Pill variant="primary" onClick={onRetry}>
              Try Again
            </Pill>
          </>
        ) : waiting ? (
          <Pill onClick={onStart}>Start Now</Pill>
        ) : (
          <>
            <Pill onClick={onDecline}>{decline}</Pill>
            <Pill variant="primary" onClick={onAccept}>
              {d.cached ? "Turn On Narrator" : "Download Voice"}
            </Pill>
          </>
        )}
      </div>
    </aside>
  )
}
