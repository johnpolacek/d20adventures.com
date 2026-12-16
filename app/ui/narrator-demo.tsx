"use client"

import type { NarratorSetup } from "@d20/ui/sound/use-narrator"
import { NarratorOffer, NarratorStatus } from "@d20/ui/stage/narrator-setup"

// The narrator's offer and its download states, as a solo web player sees them (stage/narrator-setup.tsx). Each is
// drawn from a made-up state, so nothing here downloads a voice.
const base: NarratorSetup = { available: true, voice: null, phase: "off", failure: null, download: { megabytes: 330, share: null, cached: false, metered: false }, offer: "ask", fresh: false }
const at = (over: Partial<NarratorSetup>, share: number | null = null): NarratorSetup => ({ ...base, voice: "bf_emma", ...over, download: { ...base.download!, share } })
const none = () => {}

const offers: { name: string; setup: NarratorSetup; waiting?: boolean }[] = [
  { name: "Asked on the loading screen", setup: base },
  { name: "After Download Voice", setup: at({ phase: "downloading" }, 0.42), waiting: true },
  { name: "The download failed", setup: at({ phase: "failed", failure: "load" }), waiting: true },
]

const statuses: { name: string; setup: NarratorSetup }[] = [
  { name: "Off, never downloaded", setup: base },
  { name: "Downloading", setup: at({ phase: "downloading" }, 0.42) },
  { name: "Preparing", setup: at({ phase: "preparing" }, 1) },
  { name: "Ready", setup: at({ phase: "ready", fresh: true }) },
  { name: "Stopped answering", setup: at({ phase: "failed", failure: "stall" }) },
  { name: "Browser cannot run it", setup: at({ phase: "unsupported", voice: null }) },
]

export function NarratorDemo() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start gap-6">
        {offers.map((o) => (
          <figure key={o.name} className="flex flex-col gap-2">
            <figcaption className="text-2xs text-muted-foreground">{o.name}</figcaption>
            <NarratorOffer setup={o.setup} waiting={o.waiting} decline="Play Without" onAccept={none} onDecline={none} onStart={none} onRetry={none} className="w-[360px]" />
          </figure>
        ))}
      </div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {statuses.map((s) => (
          <figure key={s.name} className="flex flex-col gap-2">
            <figcaption className="text-2xs text-muted-foreground">{s.name}</figcaption>
            <NarratorStatus setup={s.setup} onRetry={none} onOff={none} />
          </figure>
        ))}
      </div>
    </div>
  )
}
