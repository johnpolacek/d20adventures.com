"use client"

import { audio, play, preload, thump, whoosh } from "../sound/engine"
import { cn } from "../utils"
import { Portrait } from "./frame"
import { panel } from "./hud"
import { WOUND_TONE } from "./standing"

const cloth = [1, 2, 3].map(i => `/stage/sounds/fx/cloth-soft-${i}.mp3`)
export const prepareLinen = () => preload(cloth)

export function mendSound(cue: "heart" | "breath" | "hum" | number) {
  const c = audio()
  if (!c) return
  const t = c.currentTime
  if (typeof cue === "number") {
    void play([cloth[cue % 3]], "fx", { gain: cue === 3 ? 0.34 : 0.55 })
  } else if (cue === "heart") {
    thump(c, "fx", t, { peak: 0.19, from: 85, to: 47, length: 0.19 })
    thump(c, "fx", t + 0.17, { peak: 0.1, from: 74, to: 42, length: 0.17 })
  } else if (cue === "breath") {
    whoosh(c, "fx", t, { peak: 0.13, from: 560, to: 1450, length: 1.1, attack: 0.37 })
  } else {
    thump(c, "fx", t, { peak: 0.09, from: 146, to: 165, length: 1, attack: 0.19 })
  }
}

export function Linen({ count }: { count: number }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {[-16, 13, -8].map((angle, i) => (
        <span key={i} className="absolute motion-safe:transition-transform motion-safe:duration-500" style={{
          top: (50 + i * 10) + "%", height: "12%", width: "130%", left: "-15%",
          transform: `rotate(${angle}deg) scaleX(${i < count ? 1 : 0})`, transformOrigin: i === 1 ? "right" : "left",
          background: "repeating-linear-gradient(90deg,#6d503321 0 1px,transparent 1px 3px),linear-gradient(#fff5d5,#bfaa85 72%,#f7e6bd)",
          boxShadow: "0 1px 3px #251400aa",
        }} />
      ))}
    </span>
  )
}

type Patient = { name: string; image?: string; current: number; max?: number; wraps: number }
export function Mending({ people, label, detail, inOrder, finished }: {
  people: Patient[]; label: string; detail: string; inOrder: boolean; finished: boolean
}) {
  return (
    <div className="pointer-events-none absolute z-20 flex max-w-[95%] -translate-x-1/2 flex-col items-center gap-2 text-center"
      style={{ top: inOrder ? "min(24%, 10rem)" : "max(0.9rem, 3%)", left: inOrder ? "50%" : "max(40%, min(50%, 21rem))" }}>
      {!inOrder && <div className="flex gap-2">
        {people.map((p, i) => (
          <Portrait key={i} src={p.image} name={p.name} lit className="h-[72px] w-14 max-sm:h-14 max-sm:w-11">
            <span className="sr-only">{p.name}</span>
            <Linen count={p.wraps} />
            <span className="absolute inset-x-0 bottom-0 block bg-background/90 font-sans text-xs tabular-nums text-foreground">
              {!p.current ? finished ? "Stable" : "Dying" : p.current + (p.max ? "/" + p.max : " HP")}
              {/* The gain shows pale at once and fills in behind it, which a HealthBar does not do. */}
              <span className="relative block h-1 bg-background">
                {p.max && [0, 1].map(layer => <span key={layer} className="absolute inset-0 origin-left motion-safe:transition-transform"
                  style={{ transform: `scaleX(${p.current / p.max!})`, transitionDuration: layer ? "850ms" : "240ms", background: layer ? WOUND_TONE.Unhurt : "var(--color-accent-soft)" }} />)}
              </span>
            </span>
          </Portrait>
        ))}
      </div>}
      <output aria-live="polite" className={cn(panel, "max-w-[75vw] px-6 py-2")}>
        <span className="block font-display text-sm text-accent">{label}</span>
        <span className="block font-sans text-xs text-foreground">{detail}</span>
      </output>
    </div>
  )
}
