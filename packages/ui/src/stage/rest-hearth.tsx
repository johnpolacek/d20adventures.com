"use client"

// The hearth a rest is told by: what rest it is, and everyone who takes it with their hit points and Hit Point Dice as
// they come back. Embers warm the foot of the panel, and where the night ends in morning the cool light comes up over
// them as it does on the stage. The Short Rest's offer of dice (./hit-dice-card) sits by the same hearth.

import { useEffect, useState } from "react"
import { cn, type MotionProps } from "../utils"
import { HealthBar, healthOf, Portrait } from "./frame"
import { eyebrow, panel } from "./hud"
import { Linen } from "./mending"

export type RestKind = "short" | "long"
export type RestHero = {
  id: string
  name: string
  portrait?: string
  /** Hit points as the story has told them so far. The maximum waits on the rules data. */
  current: number
  maximum?: number
  dice?: { left: number; total: number }
  /** The one the story is on, or whose dice are offered. */
  lit?: boolean
  /** Strips of linen bound over the portrait, 0 to 3. */
  wraps?: number
}

const HOURS: Record<RestKind, string> = { short: "1 Hour", long: "8 Hours" }
const LABEL: Record<RestKind, string> = { short: `Short Rest · ${HOURS.short}`, long: `Long Rest · ${HOURS.long}` }

type DiceHolder = { id: string; type?: string; sheet?: unknown; hitDiceUsed?: number }

/** Each hero's Hit Point Dice, left and in all, by id. The rules data loads only while `on`. */
export function useHitPointDice(characters: readonly DiceHolder[], on: boolean): Record<string, { left: number; total: number }> {
  const [dice, setDice] = useState<Record<string, { left: number; total: number }>>({})
  const key = on ? JSON.stringify(characters.flatMap((c) => (c.type === "pc" && c.sheet ? [{ id: c.id, sheet: c.sheet, hitDiceUsed: c.hitDiceUsed }] : []))) : ""
  useEffect(() => {
    if (!key) return
    let live = true
    void import("@d20/gm-core/sheet/rest")
      .then(({ hitDiceOf }) => {
        if (!live) return
        const heroes = JSON.parse(key) as (Parameters<typeof hitDiceOf>[0] & { id: string })[]
        setDice(
          Object.fromEntries(
            heroes.flatMap((hero) => {
              const held = hitDiceOf(hero)
              return held ? [[hero.id, { left: held.left, total: held.total }]] : []
            })
          )
        )
      })
      // Without the rules data the hearth shows hit points alone.
      .catch(() => {})
    return () => {
      live = false
    }
  }, [key])
  return dice
}

/** The embers under a rest, and the morning that takes their place. Goes in a panel that is positioned and isolated. */
export function HearthGlow({ morning = false }: { morning?: boolean }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-hud">
      <span
        className={cn(
          "absolute inset-0 bg-[radial-gradient(ellipse_75%_90%_at_50%_112%,#ff8a3357,#c2491a26_48%,transparent_76%)]",
          morning && "opacity-35 transition-opacity duration-[6000ms] ease-in-out motion-reduce:transition-none starting:opacity-100"
        )}
      />
      {morning && (
        <span className="absolute inset-0 bg-[radial-gradient(ellipse_90%_80%_at_50%_-14%,#bcd6f04d,#e4a98624_52%,transparent_80%)] transition-opacity duration-[6000ms] ease-in-out motion-reduce:transition-none starting:opacity-0" />
      )}
    </span>
  )
}

/** Everyone at the rest, two to a row, with their hit points and Hit Point Dice. */
export function RestParty({ heroes, compact = false, className }: { heroes: readonly RestHero[]; compact?: boolean; className?: string }) {
  return (
    <ul className={cn("grid", compact ? "gap-x-4 gap-y-1.5" : "gap-x-6 gap-y-3", heroes.length > 1 && "grid-cols-2", className)}>
      {heroes.map((hero) => (
        <li key={hero.id} className="flex min-w-0 items-center gap-2.5">
          <Portrait src={hero.portrait} name={hero.name} lit={hero.lit} className={compact ? "h-7 w-6" : "h-11 w-9"} initialsClass="text-4xs">
            <Linen count={hero.wraps ?? 0} />
          </Portrait>
          <div className="min-w-0 flex-1">
            <div className={cn("flex items-baseline justify-between gap-2 font-serif", compact ? "text-2xs" : "text-sm")}>
              <span className="truncate text-brass-pale">{compact ? hero.name.split(" ")[0] : hero.name}</span>
              <span className="shrink-0 font-semibold tabular-nums text-foreground">
                <span className="sr-only">Hit Points </span>
                {hero.maximum ? `${hero.current}/${hero.maximum}` : hero.current}
              </span>
            </div>
            <HealthBar health={hero.maximum ? healthOf({ hitPoints: hero.current, maximum: hero.maximum }) : 0} compact={compact} className="mt-1" />
            {/* The line keeps its place until the rules data says how many. */}
            {!compact && (
              <div className="mt-1 min-h-[1.4em] font-sans text-4xs tabular-nums text-soft-foreground">{hero.dice && `Hit Point Dice ${hero.dice.left}/${hero.dice.total}`}</div>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

/** The top of the hearth: which rest, and what it is called. A small screen has room for the title and its hours alone. */
export function HearthHeading({ kind, morning = false, compact = false }: { kind: RestKind; morning?: boolean; compact?: boolean }) {
  return (
    <div className={compact ? "flex flex-row-reverse items-baseline justify-between gap-3" : undefined}>
      <span className={cn(eyebrow, "block shrink-0")}>{compact ? HOURS[kind] : LABEL[kind]}</span>
      <h2 className={cn("font-display leading-tight text-foreground", compact ? "truncate text-xs" : "mt-1 text-xl")}>{kind === "short" ? "A Short Rest" : morning ? "Rest Until Morning" : "A Long Rest"}</h2>
    </div>
  )
}

/** A rest as the story tells it. `morning` is a night that ends in daylight, and `detail` what the hero on screen got back. */
export function RestHearth({
  kind,
  morning = false,
  heroes,
  detail,
  compact = false,
  className,
  style,
  onAnimationEnd,
}: Omit<MotionProps, "className"> & { kind: RestKind; morning?: boolean; heroes: readonly RestHero[]; detail?: string; compact?: boolean; className?: string }) {
  return (
    <section aria-label={LABEL[kind]} className={cn(panel, "pointer-events-none relative isolate text-left", compact ? "px-3.5 py-2.5" : "px-6 pt-4 pb-4", className)} style={style} onAnimationEnd={onAnimationEnd}>
      <HearthGlow morning={morning} />
      <HearthHeading kind={kind} morning={morning} compact={compact} />
      <RestParty heroes={heroes} compact={compact} className={compact ? "mt-2" : "mt-3.5"} />
      <output aria-live="polite" className={cn("block font-serif text-roll-success tabular-nums", compact ? "mt-1 min-h-[1.4em] text-2xs" : "mt-2.5 min-h-[1.5em] text-sm")}>
        {detail}
      </output>
    </section>
  )
}
