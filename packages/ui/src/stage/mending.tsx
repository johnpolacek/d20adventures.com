"use client"

import { audio, play, preload, thump, whoosh } from "../sound/engine"
import { initials } from "../utils"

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
          <div key={i} className="relative h-16 w-14 overflow-hidden rounded-sm border border-accent bg-background text-accent shadow-lg max-sm:h-12 max-sm:w-10">
            {p.image ? <img src={p.image} alt={p.name} className="h-full w-full object-cover object-top" /> : initials(p.name)}
            <Linen count={p.wraps} />
            <div className="absolute inset-x-0 bottom-0 bg-background/90 font-sans text-xs tabular-nums text-foreground">
              {!p.current ? finished ? "Stable" : "Dying" : p.current + (p.max ? "/" + p.max : " HP")}
              <div className="relative h-1 bg-black">
                {p.max && [0, 1].map(layer => <div key={layer} className="absolute inset-0 origin-left motion-safe:transition-transform"
                  style={{ transform: `scaleX(${p.current / p.max!})`, transitionDuration: layer ? "850ms" : "240ms", background: layer ? "#86b97e" : "#ffedbf" }} />)}
              </div>
            </div>
          </div>
        ))}
      </div>}
      <output aria-live="polite" className="max-w-[75vw] rounded-sm bg-background/90 px-3 py-1.5 shadow-lg">
        <span className="block font-display text-sm text-accent">{label}</span>
        <span className="block font-sans text-xs text-foreground">{detail}</span>
      </output>
    </div>
  )
}
