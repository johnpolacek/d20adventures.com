"use client"

// The parts every piece of the stage's chrome is framed with: a portrait in its brass frame, the bar of a hero's hit
// points, Armor Class on its shield, the die that marks whose turn it is, a brass rule, and a panel's close button. The
// looks behind them are in components/theme.css (`stage-frame`, `stage-portrait`, `brass-rule`), and the panel and dock
// surfaces are in ./hud.

import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Button } from "../button"
import { D20_EDGES } from "../d20-edges"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { XIcon } from "../pen-icons"
import { cn, initials, onBrokenImage } from "../utils"
import { WOUND_TONE } from "./standing"

/**
 * Someone's picture in the stage's frame, or their initials where there is none or it fails to load. `lit` is whoever
 * the turn or the story is on, in gold. `foe` is an NPC in a fight, in iron red. Give it a size through `className`.
 */
export function Portrait({
  src,
  name,
  foe = false,
  lit = false,
  dead = false,
  className,
  initialsClass = "text-sm",
  children,
}: {
  src?: string
  name: string
  foe?: boolean
  lit?: boolean
  dead?: boolean
  className?: string
  initialsClass?: string
  /** What lies over the picture: a hit point band, the bandages of someone mended. */
  children?: ReactNode
}) {
  const [broken, setBroken] = useState<string>()
  const fail = () => setBroken(src)
  return (
    <span
      data-lit={lit || undefined}
      data-foe={foe || undefined}
      className={cn("stage-portrait relative block shrink-0 overflow-hidden border bg-background p-[2px] transition-[border-color,box-shadow] duration-150 ease-snap", dead && "grayscale", className)}
    >
      {src && src !== broken ? (
        <img ref={onBrokenImage(fail)} src={src} alt="" onError={fail} className="block h-full w-full object-cover object-top [filter:sepia(.2)_saturate(.88)]" />
      ) : (
        <span aria-hidden="true" className={cn("grid h-full place-items-center bg-[radial-gradient(circle_at_50%_35%,#2a2018,#0b0806)] font-display text-accent", initialsClass)}>
          {initials(name)}
        </span>
      )}
      {children}
    </span>
  )
}

/** A hero's hit points as a share of their maximum, 0 to 100. */
export const healthOf = (hero: { hitPoints: number; maximum: number }) => Math.max(0, Math.min(100, Math.round((hero.hitPoints / Math.max(1, hero.maximum)) * 100)))

const healthColor = (health: number) => (health <= 25 ? WOUND_TONE.Dead : health <= 50 ? WOUND_TONE.Bloodied : health <= 75 ? WOUND_TONE.Hurt : WOUND_TONE.Unhurt)

/** The bar of a hero's hit points, green to red. Its numbers are said beside it, so it is hidden from screen readers. */
export function HealthBar({ health, compact = false, className }: { health: number; compact?: boolean; className?: string }) {
  const fillRef = useRef<HTMLSpanElement>(null)
  const painted = useRef(false)
  useGSAP(
    () => {
      const el = fillRef.current
      if (!el) return
      const scaleX = health / 100
      const backgroundColor = healthColor(health)
      if (!painted.current || prefersReducedMotion()) {
        painted.current = true
        gsap.set(el, { scaleX, backgroundColor })
        return
      }
      const tween = gsap.to(el, { scaleX, backgroundColor, duration: 0.34, ease: "power2.out", overwrite: "auto" })
      return () => {
        tween.kill()
      }
    },
    { dependencies: [health], scope: fillRef }
  )
  return (
    <span aria-hidden="true" className={cn("block w-full border border-brass/50 bg-background shadow-[0_0_0_1px_var(--color-umber)]", compact ? "h-[4px]" : "h-[6px]", className)}>
      {/* The bar is scaled under GSAP, not resized, so a wound costs no layout. */}
      <span ref={fillRef} className="block h-full origin-left bg-[linear-gradient(180deg,#ffffff59,transparent_55%,#00000059)]" />
    </span>
  )
}

/** Armor Class on a shield. `small` is the one at the corner of a turn order portrait. */
export function ArmorBadge({ value, small = false, className }: { value: number; small?: boolean; className?: string }) {
  return (
    <span className={cn("relative grid place-items-center", small ? "h-[22px] w-[19px]" : "h-[34px] w-[30px]", className)}>
      <svg viewBox="0 0 20 23" aria-hidden="true" className="absolute inset-0 h-full w-full fill-umber stroke-brass drop-shadow-[0_1px_2px_#000c]">
        <path d="M10 1 19 4v7c0 6-4 9.5-9 11C5 20.5 1 17 1 11V4Z" strokeWidth="1.15" />
        {!small && <path d="M10 3.4 17 5.7v5.4c0 4.6-3 7.4-7 8.7-4-1.3-7-4.1-7-8.7V5.7Z" fill="none" strokeWidth=".5" opacity=".45" />}
      </svg>
      <span className={cn("relative font-serif font-semibold tabular-nums leading-none text-accent-soft", small ? "text-4xs" : "-mt-0.5 text-sm")}>{value}</span>
    </span>
  )
}

/** Whose turn the game waits on: a small gold d20, set over their portrait. */
export function TurnDie({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round" className={cn("stroke-accent drop-shadow-[0_1px_3px_#000]", className)}>
      <path d="M12 2.2 20.49 7.1V16.9L12 21.8 3.51 16.9V7.1Z" className="fill-umber stroke-umber" strokeWidth="5" />
      <path d="M12 5.94 17.25 15.03H6.75Z" className="fill-accent" stroke="none" />
      <path d={D20_EDGES.flat.facets} fill="none" strokeWidth="1" opacity=".7" />
      <path d={D20_EDGES.flat.rim} fill="none" strokeWidth="1.8" />
    </svg>
  )
}

/** A brass hairline with a gem at its middle, to close a panel's heading or part two of its sections. */
export function BrassRule({ gem = true, className }: { gem?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none relative flex h-px items-center justify-center", className)}>
      <span className="brass-rule absolute inset-0 opacity-50" />
      {gem && <span className="relative size-1.5 rotate-45 border border-brass bg-umber" />}
    </span>
  )
}

/** A panel's close button, set into its top right corner in place of the frame's gem. */
export function PanelClose({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Button
      variant="plain"
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="absolute top-0 right-0 z-10 grid size-7 place-items-center rounded-bl-hud border-b border-l border-brass/35 bg-panel text-brass-pale/75 transition-colors duration-150 ease-snap before:absolute before:top-0 before:right-0 before:-bottom-2 before:-left-2 before:content-[''] hover:bg-umber hover:text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      <XIcon aria-hidden="true" className="size-3.5" />
    </Button>
  )
}

/**
 * Calls `onClose` on a primary pointer press outside `ref`. Pass `toggle` to skip clicks on the matching
 * `[data-stage-panel-toggle="<name>"]` trigger so its own `onClick` can close the panel without reopening it.
 */
export function useOutsideDismiss(ref: RefObject<HTMLElement | null>, onClose?: () => void, options?: { enabled?: boolean; toggle?: string }) {
  const enabled = options?.enabled ?? Boolean(onClose)
  const toggle = options?.toggle
  const closeRef = useRef(onClose)
  useLayoutEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    if (!enabled) return
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      const el = ref.current
      if (!el) return
      const target = e.target
      if (target instanceof Node && (el.contains(target) || e.composedPath().includes(el))) return
      const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null
      if (toggle && element?.closest(`[data-stage-panel-toggle="${toggle}"]`)) return
      closeRef.current?.()
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    return () => document.removeEventListener("pointerdown", onPointerDown, true)
  }, [ref, enabled, toggle])
}
