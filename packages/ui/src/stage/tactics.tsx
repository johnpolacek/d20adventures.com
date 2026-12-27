"use client"

// The Tactics Lens of a fight on the stage: almost nothing until asked. A strip by the views says what the turn still
// holds (movement, Action, Bonus Action, Reaction, a spell held) and carries the way into the lens. While the lens is
// up everyone the hero may know of wears a tag with their distance, and a list beside the stage opens the one chosen:
// how far, whether they can be struck this turn, why, and what is on them. Every word of it is read from the rules
// (@d20/gm-core/sheet/awareness). Nothing is worked out here, and no model is asked.

// Types only: the rules themselves load in their own chunk (../adventure/use-tactics).
import type { AwareMark, TargetFacts, Tone, TurnFacts } from "@d20/gm-core/sheet/awareness"
import { type ReactNode, useEffect, useRef } from "react"
import { Button } from "../button"
import { AlertTriangle, Eye, Shield, Sparkles } from "../pen-icons"
import { Tip } from "../tooltip"
import { cn } from "../utils"
import { Portrait } from "./frame"
import { eyebrow, panel } from "./hud"

/** How an answer is coloured: on the floor (`hex`) and in the interface. */
export const TACTICS_TONE: Record<Tone, { hex: string; text: string; border: string }> = {
  ready: { hex: "#b7d38a", text: "text-roll-success", border: "border-roll-success/60" },
  move: { hex: "#ffd88a", text: "text-roll-critical", border: "border-roll-critical/60" },
  far: { hex: "#e39a7c", text: "text-roll-failure", border: "border-roll-failure/60" },
  spent: { hex: "#b3b3b8", text: "text-muted-foreground", border: "border-foreground/30" },
  ally: { hex: "#a49ed1", text: "text-primary-200", border: "border-primary-200/50" },
}

type Resource = "action" | "bonus" | "reaction"
const RESOURCE: Record<Resource, { name: string; tone: string; what: string }> = {
  action: { name: "Action", tone: "text-roll-success", what: "Your main deed this turn: an attack, a spell, a Dash." },
  bonus: { name: "Bonus Action", tone: "text-roll-critical", what: "A quick extra deed that some spells and features allow." },
  reaction: { name: "Reaction", tone: "text-primary-200", what: "One instant answer before your next turn, such as striking someone who walks away from you." },
}

// A circle, a triangle and a turned square, as Baldur's Gate 3 tells the three apart. Filled while it is still to
// spend, an outline once spent.
function Glyph({ kind, spent }: { kind: Resource; spent: boolean }) {
  const shape = kind === "action" ? <circle cx="8" cy="8" r="5.6" /> : kind === "bonus" ? <path d="M8 2.2 14 13.2H2Z" /> : <path d="M8 1.8 14.2 8 8 14.2 1.8 8Z" />
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("size-3.5 shrink-0", RESOURCE[kind].tone, spent && "opacity-45")} fill={spent ? "none" : "currentColor"} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      {shape}
    </svg>
  )
}

function Boot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5.2 1.8h4v6.4l4 2.2c.8.5 1 1.2 1 2.2v1.2H2.6V11c0-1 .9-1.4 1.6-2.2 1-1.2 1-2.6 1-4.6Z" />
      <path d="M2.6 11.8h11.6" />
    </svg>
  )
}

// An eye with a stroke through it.
function EyeStruck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.6 8.2C3.2 5.4 5.4 4 8 4s4.8 1.4 6.4 4.2C12.8 10.8 10.6 12.2 8 12.2S3.2 10.8 1.6 8.2Z" />
      <circle cx="8" cy="8.1" r="1.7" />
      <path d="M2.8 13.6 13.3 2.5" />
    </svg>
  )
}

function Token({ kind, spent }: { kind: Resource; spent: boolean }) {
  const r = RESOURCE[kind]
  return (
    <Tip label={`${r.name}: ${spent ? "spent" : "ready"}. ${r.what}`}>
      <span tabIndex={0} role="img" aria-label={`${r.name} ${spent ? "spent" : "ready"}`} className="inline-flex items-center rounded-hud px-0.5 focus-visible:outline-2 focus-visible:outline-accent">
        <Glyph kind={kind} spent={spent} />
      </span>
    </Tip>
  )
}

/**
 * The corner strip of a fight: the way into the lens, and beside it what the hero's turn still holds. `turn` is given
 * only on a turn this player plays, so on anyone else's the strip is the lens button alone. `on` names who bears the
 * spell the hero holds, and `onShow` shows them.
 */
export function TurnStrip({ turn, on, onShow, lens, onLens, compact = false }: { turn?: TurnFacts | null; on?: string; onShow?: () => void; lens: boolean; onLens: () => void; compact?: boolean }) {
  return (
    <div role="group" aria-label={turn ? `${turn.hero}’s turn` : "Tactics"} className={cn("flex items-center font-sans", compact ? "gap-2" : "gap-2.5")}>
      <Tip label="Show distances, reach and cover for everyone in the fight. Hold Alt, or press T.">
        <Button
          variant="plain"
          type="button"
          aria-pressed={lens}
          aria-keyshortcuts="T"
          aria-label="Tactics"
          onClick={onLens}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-hud border font-medium tracking-wide uppercase transition-[color,background-color,border-color,scale] duration-150 ease-snap focus-visible:outline-2 focus-visible:outline-accent active:scale-[0.97]",
            compact ? "px-2 py-1 text-4xs" : "px-2.5 py-1.5 text-3xs",
            "stage-navy", lens ? "border-accent text-accent" : "border-brass/45 text-soft-foreground hover:border-accent hover:text-accent"
          )}
        >
          <Eye className="size-3.5" aria-hidden="true" />
          {!compact && "Tactics"}
        </Button>
      </Tip>
      {turn && (
        <>
          <Tip label={`Movement: ${turn.hero} can still walk ${turn.left} ft of ${turn.speed} this turn.${turn.actionUsed ? "" : ` Spending the action on Dash would make it ${turn.dashLeft} ft.`}`}>
            <span tabIndex={0} role="img" aria-label={`${turn.left} feet of movement left`} className="inline-flex items-center gap-1 rounded-hud focus-visible:outline-2 focus-visible:outline-accent">
              <Boot className="size-3.5 text-accent" />
              <span className="font-mono text-xs tabular-nums text-accent-soft">{turn.left}</span>
              <span className="text-4xs text-muted-foreground">ft</span>
            </span>
          </Tip>
          <Token kind="action" spent={turn.actionUsed} />
          <Token kind="bonus" spent={turn.bonusUsed} />
          <Token kind="reaction" spent={!turn.reactionOpen} />
          {turn.concentration && (
            <Tip label={`${turn.hero} is concentrating on ${turn.concentration}${on ? `, on ${on}` : ""}. Damage can break it, and another concentration spell ends it.`}>
              <Button
                variant="plain"
                type="button"
                aria-label={`Concentrating on ${turn.concentration}${on ? `, on ${on}` : ""}`}
                onClick={onShow}
                className={cn(
                  "inline-flex min-w-0 items-center gap-1.5 rounded-hud border border-primary-200/50 bg-primary-700/40 py-0.5 text-4xs text-primary-50 transition-[border-color,scale] duration-150 ease-snap hover:border-accent focus-visible:outline-2 focus-visible:outline-accent active:scale-[0.97]",
                  compact ? "px-1.5" : "px-2"
                )}
              >
                <Sparkles className="size-3 shrink-0" aria-hidden="true" />
                {/* On a narrow screen the mark alone, with its words in the tip. */}
                <span className={cn("max-w-[13rem] truncate font-medium tracking-wide", compact ? "hidden" : "hidden xl:inline")}>
                  {turn.concentration}
                  {on && <span className="text-primary-100/80"> · {on}</span>}
                </span>
              </Button>
            </Tip>
          )}
        </>
      )}
    </div>
  )
}

/** A spell or condition on someone, with whose it is: "Hunter’s Mark · Yours". */
export function MarkChip({ mark }: { mark: AwareMark }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-hud border px-1.5 py-px font-sans text-4xs font-medium tracking-wide whitespace-nowrap",
        mark.mine ? "border-accent/60 bg-accent/15 text-accent" : mark.kind === "spell" ? "border-primary-200/50 bg-primary-700/40 text-primary-50" : "border-roll-failure/50 bg-roll-failure/10 text-roll-failure"
      )}
    >
      {mark.kind === "spell" && <Sparkles className="size-2.5 shrink-0" aria-hidden="true" />}
      {mark.name}
      {mark.by && <span className="opacity-75">· {mark.mine ? "Yours" : mark.by}</span>}
    </span>
  )
}

const SIGHT: Record<NonNullable<TargetFacts["cover"]>, string> = { none: "Clear Line Of Sight", half: "Half Cover", "three-quarters": "Three-Quarters Cover", total: "Out Of Sight" }
const feetOf = (target: TargetFacts) => (target.feet === undefined ? null : target.feet)

// The answer about one character, in order: who, how far, what you can do about it, why, and what is on them.
function Readout({ target, portrait }: { target: TargetFacts; portrait?: string }) {
  const tone = TACTICS_TONE[target.tone]
  const feet = feetOf(target)
  return (
    <span className="block text-left font-sans">
      <span className="flex items-center gap-2.5">
        {portrait && <Portrait src={portrait} name={target.name} foe={target.foe} lit className="h-10 w-8" initialsClass="text-3xs" />}
        <span className="min-w-0 flex-1 font-display text-xs leading-tight text-foreground [overflow-wrap:anywhere]">{target.name}</span>
        {feet !== null && (
          <span className="shrink-0 text-right leading-none">
            <span className="font-mono text-sm tabular-nums text-accent-soft">{feet}</span>
            <span className="ml-0.5 text-4xs tracking-wide text-muted-foreground">ft</span>
          </span>
        )}
      </span>
      <span className="mt-1.5 flex items-baseline gap-2">
        <span aria-hidden="true" className="size-1.5 shrink-0 -translate-y-px rotate-45" style={{ background: tone.hex }} />
        <span className={cn("font-display text-xs tracking-wide", tone.text)}>{target.verdict}</span>
      </span>
      {target.notes.length > 0 && (
        <span className="mt-1 block space-y-0.5 pl-3.5 font-serif text-2xs leading-snug text-soft-foreground">
          {target.notes.map((note) => (
            <span key={note} className="flex gap-1.5">
              {note.startsWith("Leaving") && <AlertTriangle className="mt-0.5 size-3 shrink-0 text-roll-failure" aria-hidden="true" />}
              <span>{note}</span>
            </span>
          ))}
        </span>
      )}
      {(target.marks.length > 0 || (target.foe && target.cover)) && (
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {target.marks.map((mark) => (
            <MarkChip key={mark.name + (mark.by ?? "")} mark={mark} />
          ))}
          {target.foe && target.cover && (
            <span className="inline-flex items-center gap-1 text-4xs text-muted-foreground">
              {target.cover === "none" ? <Eye className="size-3" aria-hidden="true" /> : <Shield className="size-3" aria-hidden="true" />}
              {SIGHT[target.cover]}
            </span>
          )}
        </span>
      )}
    </span>
  )
}

/** Structured readout for a hovered movement path, sourced directly from `awareness.ts` / `takeMove`. */
export interface PathReadoutView {
  mode: "Walk" | "Dash" | "Out of reach"
  distance: string
  extras: string[]
  tone: "move" | "far"
  threatens: boolean
}

export function formatPathReadout(approach: NonNullable<TargetFacts["approach"]>): PathReadoutView {
  const mode: PathReadoutView["mode"] = approach.needs === "move" ? "Walk" : approach.needs === "dash" ? "Dash" : "Out of reach"
  const extras: string[] = []
  if (approach.difficultTerrain) extras.push("Difficult terrain")
  if (approach.swimming) extras.push("Swim")
  if (approach.climbing) extras.push("Climb")
  if (approach.threats.length === 1) extras.push("Opportunity attack")
  else if (approach.threats.length > 1) extras.push(`${approach.threats.length} opportunity attacks`)
  return {
    mode,
    distance: `${approach.feet} ft`,
    extras,
    tone: approach.needs === "move" ? "move" : "far",
    threatens: approach.threats.length > 0,
  }
}

/** Compact pill paired with a hovered movement path on the floor: "Walk · 25 ft", "Dash · 45 ft · Difficult terrain". */
export function PathReadout({ approach, className }: { approach: NonNullable<TargetFacts["approach"]>; className?: string }) {
  const view = formatPathReadout(approach)
  const tone = TACTICS_TONE[view.tone]
  return (
    <div
      role="status"
      aria-label={[view.mode, view.distance, ...view.extras].join(", ")}
      className={cn(
        "stage-grain inline-flex items-center gap-1.5 rounded-hud border bg-panel/92 px-2.5 py-1 font-sans text-3xs whitespace-nowrap shadow-[0_6px_18px_#000b]",
        tone.border,
        className
      )}
    >
      <Boot className={cn("size-3.5", tone.text)} />
      <span className={cn("font-display font-medium tracking-wide", tone.text)}>{view.mode}</span>
      <span aria-hidden="true" className="text-muted-foreground">
        ·
      </span>
      <span className="font-mono tabular-nums text-accent-soft">{view.distance}</span>
      {view.extras.map((extra) => {
        const isThreat = extra.includes("opportunity") || extra.includes("Opportunity")
        return (
          <span key={extra} className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="text-muted-foreground">
              ·
            </span>
            {isThreat && <AlertTriangle className="size-3 shrink-0 text-roll-failure" aria-hidden="true" />}
            <span className={cn("font-medium tracking-wide", isThreat ? "text-roll-failure" : "text-soft-foreground")}>{extra}</span>
          </span>
        )
      })}
    </div>
  )
}

/**
 * How someone the hero knows of goes unseen, in a word, or null. `hidden` says they took the Hide action, which the
 * facts leave out of their marks. A spell or a feature that hides them is among the marks as Invisible.
 */
export function stealthOf(target: Pick<TargetFacts, "marks">, hidden = false): "Hidden" | "Invisible" | null {
  if (hidden) return "Hidden"
  return target.marks.some((mark) => mark.kind === "condition" && mark.name === "Invisible") ? "Invisible" : null
}

/** One line over a figure: who they are and how far, whether they go unseen, and a mark where the hero's own spell is on them. */
export function TacticsTag({
  target,
  strong = false,
  hidden = false,
  onChoose,
  onHover,
}: {
  target: TargetFacts
  strong?: boolean
  /** They are hidden by the Hide action. */
  hidden?: boolean
  onChoose?: () => void
  onHover?: (over: boolean) => void
}) {
  const stealth = stealthOf(target, hidden)
  const tone = TACTICS_TONE[target.tone]
  const feet = feetOf(target)
  const look = cn(
    "flex items-center gap-1.5 rounded-hud border bg-panel/90 px-2 py-0.5 font-sans whitespace-nowrap shadow-[0_4px_12px_#0009] transition-[border-color,scale] duration-150 ease-snap",
    strong ? cn(tone.border, "scale-105") : "border-brass/35",
    target.cover === "total" && "opacity-70"
  )
  const inside: ReactNode = (
    <>
      <span aria-hidden="true" className="size-1.5 rotate-45" style={{ background: tone.hex }} />
      <span className="max-w-[11rem] truncate text-3xs font-medium tracking-wide text-foreground">{target.name}</span>
      {feet !== null && <span className="font-mono text-3xs tabular-nums text-accent-soft">{feet} ft</span>}
      {stealth && (
        <span className="inline-flex items-center gap-1 rounded-hud border border-primary-200/50 bg-primary-700/40 px-1 py-px text-4xs font-medium tracking-wide text-primary-50">
          <EyeStruck className="size-3" />
          {stealth}
        </span>
      )}
      {target.marks.some((m) => m.mine) && <Sparkles className="size-3 text-accent" aria-hidden="true" />}
    </>
  )
  if (!onChoose) return <div className={look}>{inside}</div>
  return (
    <Button
      variant="plain"
      type="button"
      aria-label={`${target.name}${feet !== null ? `, ${feet} feet` : ""}${stealth ? `, ${stealth}` : ""}${target.foe ? `, ${target.verdict}` : ""}`}
      onClick={onChoose}
      onPointerEnter={() => onHover?.(true)}
      onPointerLeave={() => onHover?.(false)}
      onFocus={() => onHover?.(true)}
      onBlur={() => onHover?.(false)}
      className={cn(look, "pointer-events-auto hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-accent active:scale-[0.97]")}
    >
      {inside}
    </Button>
  )
}

/** The list beside the stage, one row a character, the chosen or looked-at one opened. */
export function TacticsRail({
  targets,
  portraits,
  open,
  chosen,
  onChoose,
  onHover,
  compact = false,
  maxHeight,
}: {
  targets: readonly TargetFacts[]
  portraits: Record<string, string | undefined>
  /** Whose row is opened: the one looked at, else the one chosen. */
  open: string | null
  chosen: string | null
  onChoose: (id: string) => void
  onHover: (id: string | null) => void
  compact?: boolean
  /** The room the rows have, in pixels, where the caller knows it: the list scrolls past it. */
  maxHeight?: number
}) {
  const list = useRef<HTMLUListElement>(null)
  const openRow = useRef<HTMLLIElement>(null)
  // Brings the opened row into the list by scrolling the list alone. scrollIntoView would move the page too.
  useEffect(() => {
    if (!open || !list.current || !openRow.current) return
    const room = list.current.getBoundingClientRect()
    const row = openRow.current.getBoundingClientRect()
    if (row.top < room.top) list.current.scrollTop -= room.top - row.top
    else if (row.bottom > room.bottom) list.current.scrollTop += Math.min(row.bottom - room.bottom, row.top - room.top)
  }, [open])
  return (
    <section aria-label="Everyone in the fight" className={cn(panel, compact ? "w-[230px] px-2.5 py-2" : "w-[300px] px-3.5 py-3")}>
      <div className={eyebrow}>In This Fight</div>
      <ul ref={list} className={cn("mt-1.5 divide-y divide-brass/15 overflow-y-auto", maxHeight === undefined && "max-h-[46vh]")} style={maxHeight === undefined ? undefined : { maxHeight }}>
        {targets.map((t) => {
          const tone = TACTICS_TONE[t.tone]
          const feet = feetOf(t)
          return (
            <li key={t.id} ref={open === t.id ? openRow : undefined}>
              <Button
                variant="plain"
                type="button"
                aria-pressed={chosen === t.id}
                onClick={() => onChoose(t.id)}
                onPointerEnter={() => onHover(t.id)}
                onPointerLeave={() => onHover(null)}
                onFocus={() => onHover(t.id)}
                onBlur={() => onHover(null)}
                className={cn(
                  "block w-full rounded-hud text-left transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
                  compact ? "px-1 py-1" : "px-1.5 py-1.5",
                  open === t.id && "bg-white/5"
                )}
              >
                {open === t.id ? (
                  <Readout target={t} portrait={portraits[t.id]} />
                ) : (
                  <span className="flex items-center gap-2">
                    {portraits[t.id] && <Portrait src={portraits[t.id]} name={t.name} foe={t.foe} className="h-7 w-6" initialsClass="text-4xs" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-2xs text-foreground">{t.name}</span>
                      <span className={cn("block truncate text-4xs font-medium tracking-wide uppercase", tone.text)}>{t.verdict}</span>
                    </span>
                    {feet !== null && <span className="shrink-0 font-mono text-2xs tabular-nums text-accent-soft">{feet} ft</span>}
                  </span>
                )}
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
