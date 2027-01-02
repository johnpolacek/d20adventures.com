"use client"

// The stage's heads-up display, in the Kordavos prototype's language: the painted world full-screen under a soft vignette;
// the encounter's title top-left and icon buttons top-right; a perspective bar along the bottom, and at its right end
// the map with the name of the place under it. Everything else (the narration, the GM card, plates, bubbles, the journal, character cards) is
// layered in as children.

import { type FocusEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Button, type ButtonProps } from "../button"
import { D20_EDGES } from "../d20-edges"
import { D20Icon } from "../icons"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { BookOpen } from "../pen-icons"
import { Presence } from "../presence"
import { Tip } from "../tooltip"
import { cn, titleCase } from "../utils"
import { BrassRule } from "./frame"
import { stageMotion } from "./stage-motion"

export function useMedia(query: string) {
  const [matches, setMatches] = useState(false)
  useEffect(() => {
    const mq = matchMedia(query)
    const sync = () => setMatches(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [query])
  return matches
}
// Short landscape screens (phones on their side) get compact variants.
export const useCompact = () => useMedia("(max-height: 520px)")
// Screens too short for a tall card keep a dice roll's die beside its words.
export const useShort = () => useMedia("(max-height: 700px)")

/** Says of a keyed part of a list whether it joined after the first render, the same answer every time it is asked. */
export function useJoined() {
  const late = useRef(new Map<string | number, boolean>())
  const settled = useRef(false)
  useEffect(() => {
    settled.current = true
  }, [])
  return (key: string | number) => {
    const known = late.current.get(key)
    if (known !== undefined) return known
    late.current.set(key, settled.current)
    return settled.current
  }
}

export const eyebrow = "font-sans text-4xs font-medium uppercase tracking-label text-accent"
/** A framed panel: a drawer, a card, a modal. Its corners and paper are `stage-frame` in components/theme.css. */
export const panel = "stage-frame rounded-hud border border-brass/40 bg-panel/95"
/** The bar the action dock sits in, edge to edge: a brass line along its top, brightest at the gem in its middle. */
export const dock =
  "stage-grain border-y border-brass/30 bg-panel/95 shadow-[0_-18px_44px_#0009,inset_0_1px_0_#f3d6a61f,inset_0_24px_40px_-24px_#e3b67c24] before:pointer-events-none before:absolute before:inset-x-0 before:-top-px before:h-px before:brass-rule after:pointer-events-none after:absolute after:-top-[5px] after:left-1/2 after:size-[9px] after:-translate-x-1/2 after:rotate-45 after:border after:border-brass after:bg-umber"
/** A row or a small group set into a panel: a weapon carried, an item for sale. */
export const inset = "rounded-hud border border-brass/20 bg-black/25 shadow-[inset_0_1px_8px_#0006]"
/** Where the player writes: sunk into the surface it is in, and lit while it has the focus. */
export const well =
  "rounded-hud border border-brass/40 bg-black/60 shadow-[inset_0_2px_16px_#0009,0_1px_0_#f3d6a614] transition-[border-color,box-shadow] duration-150 focus:border-accent/70 focus:outline-none focus:ring-2 focus:ring-accent/35"
/** A small tag: a vote cast, a hero to listen to, help on offer. The caller gives it a size, and `chipLit` marks the chosen one. */
export const chip = "inline-flex max-w-full items-center gap-1.5 rounded-hud border border-brass/35 bg-black/45 text-foreground/90"
export const chipLit = "border-accent/70 bg-accent/15 text-accent"
/** A chip that is pressed. */
export const chipPress =
  "transition-[color,background-color,border-color,scale,opacity] duration-150 ease-snap hover:border-accent hover:bg-accent/15 hover:text-accent focus-visible:outline-2 focus-visible:outline-accent active:scale-[0.97] disabled:opacity-50"

/** The HUD's small button: the outline button at its smallest, in a brass hairline. `active` marks the chosen one of a set, and
 * `variant="primary"` the action a panel waits on. */
export function Pill({ variant = "outline", size = "xs", active, className, ...rest }: ButtonProps) {
  return (
    <Button
      variant={variant}
      size={size}
      type="button"
      active={active}
      className={cn("rounded-hud", variant === "outline" && (active ? "border" : "stage-navy border border-brass/45 not-disabled:hover:border-accent"), className)}
      {...rest}
    />
  )
}

// A chevron, or two, thin and a little uneven, as if drawn by hand: the strokes bow and cross at the tip. It is as tall as
// the capitals beside it, raised from the middle of the line onto them (Cinzel sits high), and outlined in black like the
// epic button's lettering.
const outline = { filter: "drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000)" }
export function Chevron({ double = false, className }: { double?: boolean; className?: string }) {
  return (
    <svg
      viewBox={double ? "1.5 1.7 10.9 8.6" : "3.4 1.9 5.8 8.5"}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("h-[0.74em] shrink-0 -translate-y-[0.1em]", double ? "w-[0.94em]" : "w-[0.5em]", className)}
      style={outline}
    >
      <path d={double ? "M2.2 2.7Q5 3.7 6.4 6.2M6.1 5.8Q4.6 7.7 2.6 9.6M7.4 2.4Q10.3 3.6 11.7 6.1M11.4 5.7Q9.7 7.8 7.8 9.5" : "M4.1 2.6Q7 3.6 8.5 6.3M8.1 5.8Q6.6 7.6 4.6 9.7"} />
    </svg>
  )
}

/** The round button of the HUD, a navy seal in a brass ring. The caller gives it a size and its ring's colour. */
export const seal = "stage-navy grid place-items-center rounded-full border transition-[filter,border-color,background-color,color,scale] duration-150 ease-snap"

export function IconButton({ label, active, children, ...rest }: Omit<ButtonProps, "variant" | "size"> & { label: string; active?: boolean }) {
  return (
    <Tip label={label}>
      <Button
        variant="plain"
        type="button"
        aria-label={label}
        className={cn(
          seal,
          "h-10 w-10 active:scale-95 [&_svg]:h-4 [&_svg]:w-4",
          active ? "border-accent text-accent" : "border-brass/45 hover:border-accent"
        )}
        {...rest}
      >
        {children}
      </Button>
    </Tip>
  )
}

/** The way into the journal, at the left end of the perspective bar. `unread` lights it for an entry not yet read. */
export function JournalTrigger({ open, unread = false, compact = false, onClick }: { open: boolean; unread?: boolean; compact?: boolean; onClick: () => void }) {
  return (
    <Button
      variant="plain"
      type="button"
      data-tour="journal"
      data-stage-panel-toggle="journal"
      aria-pressed={open}
      aria-label={unread ? "Journal (new entries)" : "Journal"}
      onClick={onClick}
      className={cn(
        "group inline-flex shrink-0 items-center rounded-full pr-2 text-left transition-[color,scale] duration-150 ease-snap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 active:scale-[0.97]",
        compact ? "gap-2" : "gap-2.5"
      )}
    >
      <span className={cn(seal, "relative", compact ? "h-7 w-7" : "h-10 w-10", open || unread ? "border-accent text-accent" : "border-brass/45 text-foreground group-hover:border-accent group-hover:text-accent")}>
        <BookOpen aria-hidden="true" className={compact ? "h-3.5 w-3.5" : "h-[18px] w-[18px]"} />
        <Presence show={unread && !open} motion="pop" asChild>
          <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-accent shadow-[0_0_8px_#fcd34da0]" />
        </Presence>
      </span>
      <span
        className={cn(
          "font-display tracking-wide transition-colors duration-150 [text-shadow:0_1px_10px_#000]",
          compact ? "text-xs" : "text-sm",
          open ? "text-accent" : "text-brass-pale group-hover:text-accent"
        )}
      >
        Journal
      </span>
    </Button>
  )
}

export interface HudView {
  id: string
  label: string
}

type PerspectiveProps = {
  views: HudView[]
  activeView: string | null
  onView: (id: string) => void
  compact?: boolean
}

function Perspectives({ views, activeView, onView, compact }: PerspectiveProps) {
  const container = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(false)

  function measureEdges() {
    const el = scroller.current!
    setAtStart(el.scrollLeft <= 1)
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1)
  }

  useLayoutEffect(() => {
    // Measure the space before subtracting the arrows so they disappear as soon as all views fit.
    const measure = () => {
      setOverflow(row.current!.offsetWidth > container.current!.clientWidth)
      measureEdges()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(container.current!)
    observer.observe(row.current!)
    observer.observe(scroller.current!)
    measure()
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (overflow) row.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [activeView, overflow])

  function arrow(back: boolean) {
    return (
      <Button
        variant="plain"
        type="button"
        aria-label={back ? "Scroll views left" : "Scroll views right"}
        disabled={back ? atStart : atEnd}
        onClick={() => {
          const el = scroller.current!
          el.scrollBy({ left: (back ? -1 : 1) * el.clientWidth * 0.85, behavior: prefersReducedMotion() ? "instant" : "smooth" })
        }}
        className={cn("grid shrink-0 place-items-center rounded-hud text-accent hover:bg-white/5 disabled:opacity-30", compact ? "size-7" : "size-8")}
      >
        <Chevron className={cn("translate-y-0", back && "rotate-180")} />
      </Button>
    )
  }

  return (
    <div ref={container} data-tour="views" className="flex min-w-0 items-center">
      {overflow && arrow(true)}
      <div
        ref={scroller}
        onScroll={measureEdges}
        className="min-w-0 scroll-px-5 overflow-x-auto [scrollbar-width:none]"
        style={{ maskImage: overflow ? `linear-gradient(to right, ${atStart ? "black" : "transparent, black 22px"}, ${atEnd ? "black" : "black calc(100% - 22px), transparent"})` : undefined }}
      >
        <div ref={row} className="flex w-max gap-1 p-0.5">
          {views.map((v, i) => (
            <Button
              variant="plain"
              key={v.id}
              type="button"
              aria-pressed={activeView === v.id}
              onClick={() => onView(v.id)}
              className={cn(
                "flex shrink-0 items-center rounded-hud border whitespace-nowrap transition-[color,background-color,border-color,scale] duration-150 ease-snap active:scale-[0.97]",
                compact ? "gap-2 px-2 py-1 text-4xs" : views.length > 6 ? "gap-1.5 px-1.5 py-2.5 text-3xs" : "gap-2.5 px-4 py-3 text-3xs",
                activeView === v.id ? "stage-navy border-brass/60 text-brass-pale" : "border-transparent text-soft-foreground/85 hover:bg-white/5 hover:text-white"
              )}
            >
              <small className={cn("text-4xs tabular-nums", activeView === v.id ? "text-accent" : "text-brass/75")}>{String(i + 1).padStart(2, "0")}</small>
              {titleCase(v.label)}
            </Button>
          ))}
        </div>
      </div>
      {overflow && arrow(false)}
    </div>
  )
}

/** Tips the d20 in a control over while it is pointed at or reached by keyboard. A finger leaves it as it is. */
function tiltDie(control: Element, over: boolean) {
  const edges = over ? D20_EDGES.tilted : D20_EDGES.flat
  const still = prefersReducedMotion()
  const move = { duration: still ? 0 : over ? 0.35 : 0.25, ease: over ? "back.out(2)" : "power2.out", overwrite: true }
  gsap.to(control.querySelector("[data-d20=rim]"), { ...move, attr: { d: still ? D20_EDGES.flat.rim : edges.rim } })
  gsap.to(control.querySelector("[data-d20=facets]"), { ...move, attr: { d: still ? D20_EDGES.flat.facets : edges.facets, opacity: over ? 0.85 : 0.5 } })
}
const tilts = {
  onPointerEnter: (e: PointerEvent) => e.pointerType !== "touch" && tiltDie(e.currentTarget, true),
  onPointerLeave: (e: PointerEvent) => tiltDie(e.currentTarget, false),
  onFocus: (e: FocusEvent) => e.currentTarget.matches(":focus-visible") && tiltDie(e.currentTarget, true),
  onBlur: (e: FocusEvent) => tiltDie(e.currentTarget, false),
}

/** Where the d20 beside the title goes: a page of the website, or a screen of the app. */
export type StageHome = { label?: string } & ({ href: string } | { onClick: () => void })

export function StageHud({
  containerRef,
  title,
  location,
  views,
  activeView,
  onView,
  home,
  actions,
  bottomLeft,
  beforeViews,
  docked,
  hidden,
  compact,
  backdrop,
  map,
  danger,
  children,
}: PerspectiveProps & {
  // A hero the player plays is low or dying: the picture's edges redden.
  danger?: boolean
  containerRef: RefObject<HTMLDivElement | null>
  title: { eyebrow: string; text: string }
  // The name of the place, under the map.
  location: { name: string; status?: string; hidden?: boolean }
  // Leaves for the home screen, from the gold d20 beside the title. Without it the die is only a mark.
  home?: StageHome
  actions?: ReactNode
  // Control anchored at bottom-left of the perspective bar (e.g. Journal).
  bottomLeft?: ReactNode
  // Control placed immediately to the left of the first perspective (e.g. rewind turn).
  beforeViews?: ReactNode
  // Make room for the full-width action dock above the camera strip.
  docked?: boolean
  hidden?: boolean
  // Shown where the stage would be when there is none, such as story view's painting.
  backdrop?: ReactNode
  // A small map at the right end of the perspective bar, standing a little over its rule. Without one a compass.
  map?: ReactNode
  children?: ReactNode
}) {
  // Everything on the stage comes and goes by GSAP: see ./stage-motion.
  const root = useRef<HTMLDivElement>(null)
  const vignetteRef = useRef<HTMLDivElement>(null)
  const chromeRef = useRef<HTMLDivElement>(null)
  const hudPainted = useRef(false)
  useLayoutEffect(() => (root.current ? stageMotion(root.current) : undefined), [])
  useGSAP(
    () => {
      const targets = [vignetteRef.current, chromeRef.current].filter((el): el is HTMLDivElement => el !== null)
      if (!targets.length) return
      if (!hudPainted.current || prefersReducedMotion()) {
        hudPainted.current = true
        if (hidden) gsap.set(targets, { autoAlpha: 0 })
        else gsap.set(targets, { clearProps: "opacity,visibility" })
        return
      }
      const tween = gsap.to(targets, {
        autoAlpha: hidden ? 0 : 1,
        duration: 0.22,
        ease: "power2.out",
        overwrite: "auto",
        ...(hidden ? {} : { clearProps: "opacity,visibility" }),
      })
      return () => {
        tween.kill()
      }
    },
    { dependencies: [hidden], scope: root }
  )
  // The die has room around it in its box, which the margins take back so its edge meets the page's.
  const dieBox = compact ? "-my-0.5 -ml-1.5 size-9" : "-my-1 -ml-2 size-14"
  const dieButton = cn("block flex-none text-accent drop-shadow-[0_1px_6px_#000]", dieBox)
  const die = <D20Icon className="size-full" />
  return (
    <div ref={root} data-stage-motion className="fixed inset-0 z-screen overflow-clip bg-background font-sans text-foreground">
      {backdrop}
      <div ref={containerRef} className="absolute inset-0" />
      <div
        ref={vignetteRef}
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(180deg,rgba(28,18,12,.42),transparent 18%,transparent 58%,rgba(22,13,9,.84))" }}
      />
      <Presence show={Boolean(danger) && !hidden} motion="fade" asChild>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="stage-danger absolute inset-0" />
        </div>
      </Presence>
      <div ref={chromeRef} inert={hidden} className={cn("pointer-events-none absolute inset-0 [&>*]:pointer-events-auto", hidden && "[&>*]:pointer-events-none")}>
        <header className={cn("absolute flex items-center justify-between", compact ? "top-3 right-4 left-4" : "top-7 right-10 left-10")}>
          <div className="flex min-w-0 items-center gap-1.5">
            {home ? (
              <Tip label={home.label ?? "Home"}>
                {"href" in home ? (
                  <a href={home.href} {...tilts} aria-label={home.label ?? "Home"} className={dieButton}>
                    {die}
                  </a>
                ) : (
                  <Button variant="plain" type="button" {...tilts} aria-label={home.label ?? "Home"} onClick={home.onClick} className={dieButton}>
                    {die}
                  </Button>
                )}
              </Tip>
            ) : (
              <span className={cn("flex-none text-accent", dieBox)}>{die}</span>
            )}
            {/* Kept clear of the turn order centred at the top. */}
            <div style={{ maxWidth: compact ? "calc(50vw - var(--turn-order-half, 100px) - 58px)" : "calc(50vw - var(--turn-order-half, 134px) - 110px)" }}>
              <div className={cn(eyebrow, compact && "text-4xs")}>{title.eyebrow}</div>
              <h1 className={cn("font-display leading-[1.12] [text-shadow:0_2px_18px_#1a0e08c0]", compact ? "mt-0.5 text-sm" : "mt-1.5 text-[clamp(20px,2vw,28px)]")}>{title.text}</h1>
              {/* Under the title, out of the flow, so the title keeps its place beside the die. */}
              {title.text && <span aria-hidden="true" className={cn("brass-rule-start pointer-events-none absolute h-px w-[min(16rem,22vw)] opacity-55", compact ? "mt-0.5" : "mt-1.5")} />}
            </div>
          </div>
          <div
            className={cn("flex flex-wrap items-center justify-end", compact ? "gap-1.5" : "gap-2")}
            style={{ maxWidth: compact ? "calc(50vw - var(--turn-order-half) - 24px)" : "calc(50vw - var(--turn-order-half) - 52px)" }}
          >
            {actions}
          </div>
        </header>

        {/* The rule over the perspective bar runs edge to edge. */}
        <Presence show={views.length > 0} motion="fade" asChild>
          <div className={cn("pointer-events-none absolute inset-x-0", compact ? "bottom-11" : docked ? "bottom-14" : "bottom-24")}>
            {/* Docked, the dock's own edge is there, with no gem on it. */}
            <BrassRule gem={!docked && !compact} />
          </div>
        </Presence>
        {!compact && (
          <aside
            className={cn(
              "absolute right-10 flex items-center gap-1.5 transition-opacity duration-200 ease-snap max-md:right-4",
              docked ? "bottom-0 h-14 max-w-[210px] justify-end" : "bottom-2.5 flex-col",
              map && "z-1",
              location.hidden && "pointer-events-none opacity-0"
            )}
          >
            {map ?? (
              <svg viewBox="0 0 60 60" aria-hidden="true" className={cn("shrink-0 fill-none stroke-brass", docked ? "size-7" : "size-12")} strokeWidth=".8">
                <circle cx="30" cy="30" r="23" opacity=".4" />
                <path d="m30 1 4 25 25 4-25 4-4 25-4-25-25-4 25-4Z" />
                <circle cx="30" cy="30" r="4" />
              </svg>
            )}
            <div className={docked ? "min-w-0 flex-1 text-right" : "contents"}>
              <div className="max-w-[200px] truncate text-4xs tracking-label text-soft-foreground uppercase [text-shadow:0_1px_6px_#000]">{location.name}</div>
              <Presence show={Boolean(location.status)} motion="fade" asChild>
                <div className="text-4xs tracking-wide text-brass-pale [text-shadow:0_1px_6px_#000]">{location.status}</div>
              </Presence>
            </div>
          </aside>
        )}

        <Presence show={views.length > 0 || Boolean(bottomLeft) || Boolean(beforeViews)} motion="rise" asChild>
          <nav
            className={cn(
              "absolute flex items-center justify-between max-md:inset-x-4",
              compact ? "inset-x-4 bottom-0 h-11 gap-2" : "inset-x-10 bottom-0",
              !compact && (docked ? "h-14 gap-3" : views.length > 6 ? "h-24 gap-3" : "h-24 gap-6")
            )}
            aria-label="Perspectives"
          >
            {bottomLeft ? (
              <div className={cn("flex shrink-0 items-center", !compact && "lg:flex-1")}>
                {bottomLeft}
              </div>
            ) : (
              !compact && <div className="hidden flex-1 lg:block" />
            )}
            {(beforeViews || views.length > 0) && (
              <div className="flex min-w-0 items-center gap-1">
                {beforeViews && <div className="flex shrink-0 items-center">{beforeViews}</div>}
                {views.length > 0 && <Perspectives views={views} activeView={activeView} onView={onView} compact={compact || docked} />}
              </div>
            )}
            {/* Reserve the space of the map, or of the compass, and the place's name. They sit apart from this nav, so the map receives clicks. */}
            {!compact && <div className="min-w-[216px] flex-1 shrink-0" />}
          </nav>
        </Presence>
      </div>
      {children}
    </div>
  )
}
