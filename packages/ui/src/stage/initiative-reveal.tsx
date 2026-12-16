"use client"

// The start of a fight, as a table hears it: "Roll for initiative." A dark band opens across the stage, two brass rules
// draw out from its middle and the title rises between them. Then everyone in the fight is dealt onto it in initiative
// order, like cards set down one after another, each with the number they rolled counting up to rest. The one who acts
// first is lit. After a held beat the cards are swept up to where the turn order waits, and the band closes.
//
// It lies over the stage and takes no room, so nothing under it moves. A tap ends it early. Reduced motion shows the
// band still, with everyone on it, for a moment. `onDone` is called once either way, for the turn order to come in.

import { useRef } from "react"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { initiativeCard, initiativeLock, initiativeOpen } from "../sound/moments"
import { cn } from "../utils"
import { eyebrow } from "./hud"

export interface InitiativeEntry {
  id: string
  name: string
  portrait?: string
  npc?: boolean
  /** What they rolled, with their bonus. Left out, the card carries its place in the order. */
  initiative?: number
}

// When each part arrives, in seconds.
const TITLE = 0.18
const DEAL = 0.62
const STEP = 0.09
const HOLD = 1.05
// How long the still band stays with reduced motion.
const STILL = 1.8

const initials = (name: string) =>
  name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")

export function InitiativeReveal({
  order,
  title = "Roll for Initiative",
  label = "Combat Begins",
  compact = false,
  onDone,
}: {
  /** Everyone in the fight, the first to act first. */
  order: readonly InitiativeEntry[]
  title?: string
  label?: string
  compact?: boolean
  onDone?: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const run = useRef<gsap.core.Timeline | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const key = order.map((entry) => entry.id).join()
  useGSAP(
    () => {
      let told = false
      const finish = () => {
        if (told) return
        told = true
        done.current?.()
      }
      if (prefersReducedMotion()) {
        initiativeOpen()
        const wait = gsap.delayedCall(STILL, finish)
        return () => wait.kill()
      }
      const q = gsap.utils.selector(root)
      const cards = q("[data-init=card]")
      const tl = gsap.timeline({ defaults: { overwrite: "auto" }, onComplete: finish })
      run.current = tl
      tl.call(initiativeOpen, [], 0)
        .from(q("[data-init=band]"), { autoAlpha: 0, scaleY: 0.4, duration: 0.4, ease: "power2.out", clearProps: "opacity,visibility,transform" }, 0)
        .from(q("[data-init=rule]"), { scaleX: 0, duration: 0.7, ease: "expo.out", clearProps: "transform" }, 0.08)
        .from(q("[data-init=gem]"), { scale: 0, rotation: -90, duration: 0.45, ease: "back.out(2.4)", clearProps: "transform" }, 0.16)
        .from(q("[data-init=label]"), { autoAlpha: 0, y: 6, duration: 0.3, ease: "power2.out", clearProps: "opacity,visibility,transform" }, TITLE)
        // The title rises out of its own line.
        .from(q("[data-init=title]"), { yPercent: 115, duration: 0.55, ease: "expo.out", clearProps: "transform" }, TITLE + 0.04)
      // Each card is set down a little askew and straightens, and its number counts up to what was rolled.
      cards.forEach((card, i) => {
        const at = DEAL + i * STEP
        tl.call(() => initiativeCard(i), [], at)
        tl.from(card, { autoAlpha: 0, y: 30, scale: 0.86, rotation: i % 2 ? 5 : -5, duration: 0.42, ease: "back.out(1.7)", clearProps: "opacity,visibility,transform" }, at)
        const number = card.querySelector<HTMLElement>("[data-init=number]")
        const final = Number(number?.dataset.value)
        if (number && Number.isFinite(final) && final > 1) {
          const count = { n: 1 }
          tl.to(count, { n: final, duration: 0.36, ease: "power1.out", onUpdate: () => (number.textContent = String(Math.round(count.n))), onComplete: () => (number.textContent = String(final)) }, at + 0.06)
        }
      })
      const dealt = DEAL + Math.max(0, cards.length - 1) * STEP + 0.42
      tl.from(q("[data-init=first]"), { autoAlpha: 0, scale: 1.25, duration: 0.4, ease: "power2.out", clearProps: "opacity,visibility,transform" }, dealt)
      // The lock-in: a glint runs the rules, and the cards are swept up to where the turn order waits.
      const lock = dealt + HOLD
      // The stage this lies over, read as the cards leave.
      const box = () => (root.current?.offsetParent ?? root.current)?.getBoundingClientRect()
      const top = () => box()?.top ?? 0
      const middle = () => {
        const rect = box()
        return rect ? rect.left + rect.width / 2 : window.innerWidth / 2
      }
      tl.addLabel("lock", lock)
        .call(initiativeLock, [], lock)
        .fromTo(q("[data-init=glint]"), { autoAlpha: 1, xPercent: -120 }, { xPercent: 420, duration: 0.5, ease: "power2.in", immediateRender: false, clearProps: "opacity,visibility,transform" }, lock - 0.18)
        // Up to the top of the stage and in toward its middle, where the turn order sits.
        .to(
          cards,
          {
            x: (_i: number, el: Element) => (middle() - (el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2)) * 0.45,
            y: (_i: number, el: Element) => -(el.getBoundingClientRect().top - top() - 16),
            scale: 0.6,
            autoAlpha: 0,
            duration: 0.4,
            ease: "power3.in",
            stagger: 0.025,
          },
          lock
        )
        .to(q("[data-init=gem]"), { scale: 0, duration: 0.25, ease: "power2.in" }, lock + 0.1)
        .to(q("[data-init=words]"), { autoAlpha: 0, y: -8, duration: 0.25, ease: "power2.in" }, lock)
        .to(q("[data-init=rule]"), { scaleX: 0, duration: 0.35, ease: "power3.in" }, lock + 0.1)
        .to(q("[data-init=band]"), { autoAlpha: 0, scaleY: 0.5, duration: 0.3, ease: "power2.in" }, lock + 0.2)
      return () => {
        run.current = null
      }
    },
    { dependencies: [key], scope: root, revertOnUpdate: true }
  )
  // A tap goes straight to the lock-in, and a tap on that to the end.
  const skip = () => {
    const tl = run.current
    if (!tl || tl.progress() === 1) return
    if (tl.time() < tl.labels.lock) tl.seek("lock", false)
    else tl.progress(1)
  }
  const speech = `${title}. ${order.map((entry, i) => `${i + 1}, ${entry.name}${entry.initiative === undefined ? "" : `, ${entry.initiative}`}`).join(". ")}.`
  return (
    <div ref={root} onClick={skip} role="status" className={cn("absolute inset-x-0 z-raised flex cursor-pointer flex-col items-center", compact ? "top-[8%]" : "top-[18%]")}>
      <span className="sr-only">{speech}</span>
      <div data-init="band" aria-hidden="true" className="pointer-events-none absolute -inset-y-10 inset-x-0 bg-[linear-gradient(180deg,transparent,#000000d9_22%,#0a0705e6_50%,#000000d9_78%,transparent)]" />
      <div aria-hidden="true" className={cn("relative flex w-[min(720px,88%)] flex-col items-center", compact ? "gap-2" : "gap-4")}>
        <div className="relative flex w-full items-center justify-center">
          <span data-init="rule" className="h-px w-full bg-[linear-gradient(90deg,transparent,#e3b67c_30%,#e3b67c_70%,transparent)]" />
          <span data-init="gem" className="absolute size-2.5 rotate-45 border border-[#e3b67c] bg-background shadow-[0_0_10px_#e3b67c80]" />
          <span data-init="glint" className="pointer-events-none invisible absolute left-0 h-[3px] w-1/4 bg-[linear-gradient(90deg,transparent,#fff7dc,transparent)] opacity-0 blur-[1px]" />
        </div>
        <div data-init="words" className="flex flex-col items-center text-center">
          <div data-init="label" className={eyebrow}>
            {label}
          </div>
          {/* The line the title rises out of. Its room is kept from the first paint. */}
          <div className="overflow-hidden pt-1">
            <h2 data-init="title" className={cn("text-balance font-display font-normal tracking-wide text-accent-soft [text-shadow:0_2px_18px_#000]", compact ? "text-xl" : "text-3xl")}>
              {title}
            </h2>
          </div>
        </div>
        <ol className={cn("flex flex-wrap items-start justify-center", compact ? "gap-2" : "gap-3.5")}>
          {order.map((entry, i) => (
            <li key={entry.id} data-init="card" className={cn("relative flex flex-col items-center", compact ? "w-[58px]" : "w-[76px]")}>
              {i === 0 && (
                <span data-init="first" className={cn("pointer-events-none absolute inset-x-0 top-0 shadow-[0_0_0_1px_#fcd34d,0_0_22px_#fcd34d80]", compact ? "h-[70px]" : "h-[96px]")} />
              )}
              <div className={cn("w-full border bg-background p-[2px] shadow-[0_0_0_2px_#1c1410,0_6px_18px_#000a]", compact ? "h-[70px]" : "h-[96px]", entry.npc ? "border-[#8a4a3a]" : "border-[#e3b67c]")}>
                {entry.portrait ? (
                  <img src={entry.portrait} alt="" className="block h-full w-full object-cover object-top [filter:sepia(.2)_saturate(.88)]" />
                ) : (
                  <span className={cn("grid h-full place-items-center bg-[radial-gradient(circle_at_50%_35%,#2a2018,#0b0806)] font-display text-accent", compact ? "text-sm" : "text-xl")}>{initials(entry.name)}</span>
                )}
              </div>
              {/* What they rolled, on a brass plaque over the portrait's foot. */}
              <span
                className={cn(
                  "relative -mt-2.5 grid place-items-center rounded-hud border border-[#e3b67c] bg-[#1c1410] font-mono leading-none tabular-nums text-accent shadow-[0_2px_6px_#000c]",
                  compact ? "h-4 min-w-6 px-1 text-4xs" : "h-6 min-w-9 px-1.5 text-sm"
                )}
              >
                <span data-init="number" data-value={entry.initiative ?? i + 1}>
                  {entry.initiative ?? i + 1}
                </span>
              </span>
              <span className={cn("mt-1 w-full truncate text-center font-display tracking-wide [text-shadow:0_1px_6px_#000]", compact ? "text-4xs" : "text-3xs", i === 0 ? "text-accent" : "text-soft-foreground")}>
                {entry.name.split(" ")[0]}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
