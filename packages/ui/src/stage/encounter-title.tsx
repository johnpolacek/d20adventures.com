"use client"

// A quiet chapter title as a non-combat encounter begins. A dark band opens across the upper stage, two brass rules
// draw out from a diamond gem, the place eyebrow and encounter title rise out of their line, hold for an unhurried
// beat, and clear cleanly as a soft glint crosses the rule.
//
// It lies over the stage and takes no room, so nothing under it moves. A tap ends it early. Reduced motion holds the
// band still for a moment. `onDone` is called once either way.

import { useRef } from "react"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { encounterTitleOpen } from "../sound/moments"
import { cn } from "../utils"
import { eyebrow } from "./hud"

const TITLE = 0.16
const HOLD = 1.25
const STILL = 1.6

export function EncounterTitle({
  title,
  label = "Entering",
  subtitle,
  compact = false,
  onDone,
}: {
  /** The encounter's title. */
  title: string
  /** Short eyebrow above the title, such as the place or adventure name. */
  label?: string
  /** Optional quiet one-line subtitle under the title. */
  subtitle?: string
  compact?: boolean
  onDone?: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const run = useRef<gsap.core.Timeline | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  useGSAP(
    () => {
      let told = false
      const finish = () => {
        if (told) return
        told = true
        done.current?.()
      }
      if (prefersReducedMotion()) {
        encounterTitleOpen()
        const wait = gsap.delayedCall(STILL, finish)
        return () => wait.kill()
      }
      const q = gsap.utils.selector(root)
      const tl = gsap.timeline({ defaults: { overwrite: "auto" }, onComplete: finish })
      run.current = tl
      const leave = TITLE + 0.6 + HOLD
      tl.call(encounterTitleOpen, [], 0)
        .from(q("[data-enc=band]"), { autoAlpha: 0, scaleY: 0.45, duration: 0.42, ease: "power2.out", clearProps: "opacity,visibility,transform" }, 0)
        .from(q("[data-enc=rule]"), { scaleX: 0, duration: 0.65, ease: "expo.out", clearProps: "transform" }, 0.08)
        .from(q("[data-enc=gem]"), { scale: 0, rotation: -90, duration: 0.42, ease: "back.out(2.2)", clearProps: "transform" }, 0.14)
        .from(q("[data-enc=label]"), { autoAlpha: 0, y: 5, duration: 0.3, ease: "power2.out", clearProps: "opacity,visibility,transform" }, TITLE)
        .from(q("[data-enc=title]"), { yPercent: 115, duration: 0.54, ease: "expo.out", clearProps: "transform" }, TITLE + 0.05)
      if (subtitle) {
        tl.from(q("[data-enc=subtitle]"), { autoAlpha: 0, y: 6, duration: 0.34, ease: "power2.out", clearProps: "opacity,visibility,transform" }, TITLE + 0.24)
      }
      tl.addLabel("leave", leave)
        .fromTo(q("[data-enc=glint]"), { autoAlpha: 1, xPercent: -120 }, { xPercent: 420, duration: 0.5, ease: "power2.in", immediateRender: false, clearProps: "opacity,visibility,transform" }, leave - 0.18)
        .to(q("[data-enc=words]"), { autoAlpha: 0, y: -6, duration: 0.28, ease: "power2.in" }, leave)
        .to(q("[data-enc=gem]"), { scale: 0, duration: 0.24, ease: "power2.in" }, leave + 0.06)
        .to(q("[data-enc=rule]"), { scaleX: 0, duration: 0.34, ease: "power3.in" }, leave + 0.08)
        .to(q("[data-enc=band]"), { autoAlpha: 0, scaleY: 0.55, duration: 0.3, ease: "power2.in" }, leave + 0.14)
      return () => {
        run.current = null
      }
    },
    { dependencies: [title, label, subtitle], scope: root, revertOnUpdate: true }
  )
  const skip = () => {
    const tl = run.current
    if (!tl || tl.progress() === 1) return
    if (tl.time() < tl.labels.leave) tl.seek("leave", false)
    else tl.progress(1)
  }
  const speech = `${label ? `${label}. ` : ""}${title}${subtitle ? `. ${subtitle}` : ""}.`
  return (
    <div ref={root} onClick={skip} role="status" className={cn("absolute inset-x-0 z-raised flex cursor-pointer flex-col items-center", compact ? "top-[10%]" : "top-[18%]")}>
      <span className="sr-only">{speech}</span>
      <div data-enc="band" aria-hidden="true" className="pointer-events-none absolute -inset-y-8 inset-x-0 bg-[linear-gradient(180deg,transparent,#000000cc_24%,#0a0705dd_50%,#000000cc_76%,transparent)]" />
      <div aria-hidden="true" className={cn("relative flex w-[min(640px,84%)] flex-col items-center", compact ? "gap-1.5" : "gap-3")}>
        <div className="relative flex w-full items-center justify-center">
          <span data-enc="rule" className="h-px w-full bg-[linear-gradient(90deg,transparent,#e3b67c_30%,#e3b67c_70%,transparent)]" />
          <span data-enc="gem" className="absolute size-2 rotate-45 border border-[#e3b67c] bg-background shadow-[0_0_8px_#e3b67c70]" />
          <span data-enc="glint" className="pointer-events-none invisible absolute left-0 h-[3px] w-1/4 bg-[linear-gradient(90deg,transparent,#fff7dc,transparent)] opacity-0 blur-[1px]" />
        </div>
        <div data-enc="words" className="flex flex-col items-center text-center">
          {label && (
            <div data-enc="label" className={eyebrow}>
              {label}
            </div>
          )}
          <div className="overflow-hidden">
            <h2
              data-enc="title"
              className={cn(
                "font-display font-semibold tracking-wide text-accent-soft [text-shadow:0_2px_20px_#000,0_0_4px_#000]",
                compact ? "mt-0.5 text-lg leading-tight" : "mt-1 text-[clamp(22px,2.8vw,34px)] leading-[1.15]"
              )}
            >
              {title}
            </h2>
          </div>
          {subtitle && (
            <p data-enc="subtitle" className={cn("font-serif text-foreground/80 italic [text-shadow:0_1px_10px_#000]", compact ? "mt-0.5 text-2xs" : "mt-1 text-sm")}>
              {subtitle}
            </p>
          )}
        </div>
        <div className="relative flex w-full items-center justify-center">
          <span data-enc="rule" className="h-px w-full bg-[linear-gradient(90deg,transparent,#e3b67c_30%,#e3b67c_70%,transparent)]" />
        </div>
      </div>
    </div>
  )
}
