"use client"

// Turn order across the top of the stage, as in Baldur's Gate 3: everyone in initiative order, whoever the story is
// about larger and framed in gold. Whoever's turn the game waits on is lit in gold and carries a small gold d20,
// also while the story of an earlier turn is still read. A portrait lights with its figure when either is looked at
// (`litId`, `onHover`). Clicking a portrait takes the camera to that character, and a
// right-click, or the keyboard's menu key, examines them (./examine-card). A
// hero's portrait carries their hit points as numbers with any Temporary Hit Points, a bar under it, and their Armor
// Class on a shield. An NPC shows
// one wound word instead, never a number. A dying hero shows their Death Saving Throws, and the Stable and the dead say
// so. The name under the strip carries that character's conditions and lasting spells, and who the turn passed over to
// reach its actor.

import { useEffect, useLayoutEffect, useRef } from "react"
import { Button } from "../button"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { Presence, Swap } from "../presence"
import { Tip } from "../tooltip"
import { cn, entrance, type MotionProps } from "../utils"
import { ArmorBadge, HealthBar, healthOf, Portrait, TurnDie } from "./frame"
import { Linen } from "./mending"
import { DeathSaveMarks } from "./roll-parts"
import { hitPointsShort, type Standing, standingWords, WOUND_TONE } from "./standing"

export interface OrderEntry {
  id: string
  name: string
  portrait?: string
  wraps?: number
  npc?: boolean
  // Left out for a hero whose sheet is not read yet.
  standing?: Standing
  // In words: "Prone, Poisoned, Dodging, Bless, Concentrating On Bless".
  conditions?: string
}

type Chip = { entry: OrderEntry; here: boolean; step: number }

// The strip's portraits: everyone in the order, and whoever just left it, kept in their place while they go. Those
// there from the start come in one after another, and one who joins later comes in at once.
function useChips(order: OrderEntry[]): Chip[] {
  const last = useRef<Chip[]>([])
  const before = last.current
  const known = new Map(before.map((chip) => [chip.entry.id, chip]))
  const ids = new Set(order.map((c) => c.id))
  const chips: Chip[] = order.map((entry, i) => {
    const was = known.get(entry.id)
    return { entry, here: true, step: was?.here ? was.step : before.length ? 0 : i }
  })
  before.forEach((chip, i) => {
    if (ids.has(chip.entry.id)) return
    const ahead = i > 0 ? chips.findIndex((c) => c.entry.id === before[i - 1].entry.id) : -1
    chips.splice(ahead + 1, 0, { ...chip, here: false })
  })
  last.current = chips
  // Whoever left is forgotten once they are gone from the screen.
  const gone = chips
    .filter((chip) => !chip.here)
    .map((chip) => chip.entry.id)
    .join()
  useEffect(() => {
    if (!gone) return
    const timer = setTimeout(() => {
      last.current = last.current.filter((chip) => chip.here)
    }, 400)
    return () => clearTimeout(timer)
  }, [gone])
  return chips
}

export function TurnOrder({
  order,
  activeId,
  turnId = null,
  label,
  passed,
  compact = false,
  onPick,
  onExamine,
  litId = null,
  onHover,
  className,
  style,
  onAnimationEnd,
}: MotionProps & {
  order: OrderEntry[]
  activeId: string | null
  // Whose turn the game is on.
  turnId?: string | null
  label?: string
  // Who the turn passed over to reach whose turn it is, in words: "Thalbern, Stunned".
  passed?: string
  compact?: boolean
  onPick: (id: string) => void
  // Examines a character: asked for with a right-click, where a click is the camera's.
  onExamine?: (id: string) => void
  // Whoever is looked at on the stage, lit here too, and a portrait looked at here, to light them there.
  litId?: string | null
  onHover?: (id: string | null) => void
}) {
  const labelled = order.find((c) => c.id === activeId)
  const chips = useChips(order)
  // Half the strip's width, for the encounter's title at the top left to keep clear of it however many take turns.
  const strip = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = strip.current
    if (!el) return
    const root = document.documentElement.style
    const update = () => root.setProperty("--turn-order-half", `${Math.ceil(el.offsetWidth / 2)}px`)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.removeProperty("--turn-order-half")
    }
  }, [])
  // Gentle GSAP accent pulse when active spotlight or current turn moves to a portrait (clears inline transform at rest).
  const activeChanged = useRef(false)
  useGSAP(
    () => {
      const el = strip.current
      if (!el) return
      if (!activeChanged.current || prefersReducedMotion()) {
        activeChanged.current = true
        return
      }
      const focusId = activeId ?? turnId
      if (!focusId) return
      const target = el.querySelector<HTMLElement>(`[data-turn-chip="${CSS.escape(focusId)}"]`)
      if (!target) return
      const tween = gsap.fromTo(target, { scale: 0.94 }, { scale: 1, duration: 0.24, ease: "back.out(2)", overwrite: "auto", clearProps: "transform" })
      return () => {
        tween.kill()
      }
    },
    { dependencies: [activeId, turnId], scope: strip }
  )
  return (
    <div
      data-tour="turns"
      className={cn("pointer-events-auto absolute left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-col items-center", compact ? "top-2" : "top-6", entrance("enter-drop", className))}
      style={style}
      onAnimationEnd={onAnimationEnd}
    >
      <div ref={strip} className="flex max-w-full items-end gap-1.5 overflow-x-auto px-2 pt-2">
        {chips.map(({ entry: c, here, step }) => {
          const active = c.id === activeId
          const turn = c.id === turnId
          const s = c.standing
          const hero = s?.kind === "hero" ? s : undefined
          const health = hero ? healthOf(hero) : undefined
          const band = hero ? hitPointsShort(hero) : s && s.kind !== "wound" ? standingWords(s).split(",")[0] : undefined
          const name = `${c.name}${c.npc ? " (NPC)" : ""}${s ? `, ${standingWords(s)}` : ""}${c.conditions ? `, ${c.conditions}` : ""}${turn ? ", their turn" : ""}`
          return (
            <Presence key={c.id} show={here} motion="pop" index={step} asChild>
              <div data-turn-chip={c.id} className="relative flex shrink-0 flex-col items-center">
                <Presence show={turn} motion="pop" initial={false} asChild>
                  <span aria-hidden="true" className={cn("pointer-events-none absolute left-1/2 z-10 -translate-x-1/2", compact ? "-top-2" : "-top-2.5")}>
                    <TurnDie className={compact ? "size-4" : "size-5"} />
                  </span>
                </Presence>
                <Tip label={name}>
                  <Button
                    variant="plain"
                    type="button"
                    onClick={() => onPick(c.id)}
                    onPointerEnter={onHover ? () => onHover(c.id) : undefined}
                    onPointerLeave={onHover ? () => onHover(null) : undefined}
                    onFocus={onHover ? () => onHover(c.id) : undefined}
                    onBlur={onHover ? () => onHover(null) : undefined}
                    onContextMenu={
                      onExamine
                        ? (e) => {
                            e.preventDefault()
                            onExamine(c.id)
                          }
                        : undefined
                    }
                    aria-label={name}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "block transition-[opacity,scale] duration-150 ease-snap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-95",
                      !active && !turn && c.id !== litId && "opacity-80 hover:opacity-100"
                    )}
                  >
                    <Portrait
                      src={c.portrait}
                      name={c.name}
                      foe={c.npc}
                      lit={active || turn || c.id === litId}
                      dead={s?.kind === "dead"}
                      className={compact ? (active ? "h-12 w-10" : "h-9 w-8") : active ? "h-[78px] w-[62px]" : "h-[58px] w-[46px]"}
                    >
                      {!!c.wraps && <Linen count={c.wraps} />}
                      {band && (
                        <span
                          className={cn(
                            "absolute inset-x-0 bottom-0 z-1 truncate bg-linear-to-t from-background via-background/85 to-background/40 text-center font-sans tabular-nums leading-tight",
                            hero || s?.kind === "stable" ? "text-foreground" : "tracking-wide text-roll-failure",
                            !compact && active ? "text-3xs" : "text-4xs"
                          )}
                        >
                          {band}
                        </span>
                      )}
                    </Portrait>
                  </Button>
                </Tip>
                {/* Armor Class on a shield at the portrait's corner. */}
                <Presence show={Boolean(hero)} motion="fade" initial={false} asChild>
                  {hero && (
                    <span aria-hidden="true" className={cn("pointer-events-none absolute z-10", compact ? "-top-1 -left-1.5" : "-top-1.5 -left-2")}>
                      <ArmorBadge value={hero.armorClass} small className={cn(compact && "h-4 w-3.5")} />
                    </span>
                  )}
                </Presence>
                <Presence show={health !== undefined} motion="fade" initial={false} asChild>
                  {health !== undefined && (
                    // As tall as an NPC's wound word, so everyone's portrait stands on one line.
                    <div className={cn("h-2.5 w-full", compact ? "mt-0.5" : "mt-1")}>
                      <HealthBar health={health} compact={compact} />
                    </div>
                  )}
                </Presence>
                {s?.kind === "wound" && (
                  <span
                    aria-hidden="true"
                    // Unhurt goes unsaid. It keeps its room, so the portrait does not shift at the first wound.
                    className={cn(
                      "h-2.5 font-sans text-4xs leading-none tracking-label uppercase [text-shadow:0_1px_3px_#000]",
                      compact ? "mt-0.5" : "mt-1",
                      s.word === "Unhurt" && "invisible"
                    )}
                    style={{ color: WOUND_TONE[s.word] }}
                  >
                    {s.word}
                  </span>
                )}
                <Presence show={s?.kind === "dying"} motion="fade" initial={false} asChild>
                  {s?.kind === "dying" && (
                    <span aria-hidden="true" className={compact ? "mt-0.5 scale-75" : "mt-1"}>
                      <DeathSaveMarks saves={s} compact label={false} />
                    </span>
                  )}
                </Presence>
              </div>
            </Presence>
          )
        })}
      </div>
      {label && (
        <Swap id={label} asChild>
          <div dir="auto" className={cn("max-w-[min(32rem,100%)] text-center font-display tracking-wide text-accent-soft [overflow-wrap:anywhere] [text-shadow:0_1px_8px_#000,0_0_2px_#000]", compact ? "mt-1 text-xs" : "mt-2 text-base")}>{label}</div>
        </Swap>
      )}
      <Presence show={Boolean(label && labelled?.conditions)} motion="fade" initial={false} asChild>
        {label && labelled?.conditions && (
          <div className={cn("max-w-[min(36rem,100%)] text-center font-serif text-foreground italic [overflow-wrap:anywhere] [text-shadow:0_1px_6px_#000,0_0_2px_#000]", compact ? "text-4xs" : "text-xs")}>{labelled.conditions}</div>
        )}
      </Presence>
      <Presence show={Boolean(passed)} motion="fade" initial={false} asChild>
        {passed && (
          <div className={cn("flex max-w-[min(36rem,100%)] flex-wrap items-baseline justify-center gap-x-2 text-center [text-shadow:0_1px_6px_#000,0_0_2px_#000]", compact ? "mt-0.5" : "mt-1")}>
            <span className={cn("shrink-0 font-sans font-medium tracking-label text-muted-foreground uppercase", compact ? "text-4xs" : "text-4xs")}>Passed Over</span>
            <span className={cn("font-serif text-roll-failure [overflow-wrap:anywhere]", compact ? "text-4xs" : "text-xs")}>{passed}</span>
          </div>
        )}
      </Presence>
    </div>
  )
}
