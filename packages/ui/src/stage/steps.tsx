"use client"

// Moving by pointing at the scene, as in Baldur's Gate 3: the Move, Jump and Sneak switches by the action card, the line at
// the pointer that says what a step comes to, and the mark on a window one can leap in at. Every word is read from the
// rules (@d20/gm-core/sheet/step). Nothing is worked out here, and no model is asked.

import { Button } from "../button"
import { AlertTriangle } from "../pen-icons"
import { Tip } from "../tooltip"
import { cn } from "../utils"
import { TACTICS_TONE } from "./tactics"

/** What a step comes to, in words, or why it cannot be taken. */
export type StepFacts =
  | {
      ok: true
      how: "walk" | "jump"
      feet: number
      /** Their feet run out before the spot pointed at. */
      short?: boolean
      /** It takes all the movement they have. */
      takesAll?: boolean
      /** What is rolled on the way: "Athletics DC 10", "Stealth". */
      rolls: readonly string[]
      /** What is on the way: "Water", "Fire". */
      dangers: readonly string[]
      /** Who may strike as they go. */
      threats: readonly string[]
      /** What going quietly spends: "Action", "Bonus Action". */
      spends?: string
    }
  | { ok: false; reason: string }

const Dot = () => (
  <span aria-hidden="true" className="text-muted-foreground">
    ·
  </span>
)

// Two boots' prints, a leap over a gap, and a hood drawn low.
const GLYPH = {
  walk: <path d="M5.2 1.8h4v6.4l4 2.2c.8.5 1 1.2 1 2.2v1.2H2.6V11c0-1 .9-1.4 1.6-2.2 1-1.2 1-2.6 1-4.6ZM2.6 11.8h11.6" />,
  jump: <path d="M1.4 13.4h3.4M11.2 13.4h3.4M3 10.8C3.6 5.6 6 3 8.4 3c2.2 0 3.9 2 4.6 5.8M10.6 7.2l2.5 2 1.7-2.8" />,
  sneak: <path d="M3 13.8c-.4-6.4 1.6-11 5.2-11.6 3.4.6 5.2 5.2 4.8 11.6M5.6 13.8c-.3-3.6.6-6 2.4-6.4 1.8.4 2.7 2.8 2.4 6.4M6.8 10.6h.1M9.1 10.6h.1" />,
}
function Glyph({ kind, className }: { kind: keyof typeof GLYPH; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      {GLYPH[kind]}
    </svg>
  )
}

/** The line at the pointer: "Walk · 25 ft · Water", "Jump · 9 ft · Athletics DC 10", or why not. */
export function StepReadout({ step, className }: { step: StepFacts; className?: string }) {
  const tone = TACTICS_TONE[step.ok ? "move" : "far"]
  const extras = !step.ok ? [] : [...(step.short ? ["As far as you can"] : []), ...step.rolls, ...(step.spends ? [`Takes your ${step.spends}`] : []), ...step.dangers]
  return (
    <div
      role="status"
      className={cn(
        "stage-grain inline-flex w-max max-w-[22rem] flex-wrap items-center gap-x-1.5 rounded-hud border bg-panel/92 px-2.5 py-1 font-sans text-3xs shadow-[0_6px_18px_#000b]",
        tone.border,
        className
      )}
    >
      {step.ok ? (
        <>
          <Glyph kind={step.how} className={cn("size-3.5", tone.text)} />
          <span className={cn("font-display font-medium tracking-wide", tone.text)}>{step.how === "jump" ? "Jump" : "Walk"}</span>
          <Dot />
          <span className="font-mono tabular-nums text-accent-soft">{step.takesAll ? "All Movement" : `${step.feet} ft`}</span>
          {extras.map((extra) => (
            <span key={extra} className="inline-flex items-center gap-1.5">
              <Dot />
              <span className="font-medium tracking-wide text-soft-foreground">{extra}</span>
            </span>
          ))}
          {step.threats.length > 0 && (
            <span className="inline-flex items-center gap-1 text-roll-failure">
              <Dot />
              <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
              <span className="font-medium tracking-wide">{step.threats.length > 1 ? `${step.threats.length} can strike you` : `${step.threats[0]} can strike you`}</span>
            </span>
          )}
        </>
      ) : (
        <span className={cn("font-medium tracking-wide", tone.text)}>{step.reason}</span>
      )}
    </div>
  )
}

/** What was thrown on the way of a step, or came of it, as the hero shows it for a moment. */
export type StepNews = { key: string; text: string; /** The die against what it had to meet: "17 / DC 10". */ roll?: string; good?: boolean }

/** The rolls of a step just taken: "Stealth 17 / DC 15 Success", over the hero's head. */
export function StepRolls({ news, className }: { news: readonly StepNews[]; className?: string }) {
  return (
    <ul role="status" className={cn("flex flex-col items-center gap-1 font-sans", className)}>
      {news.map((item) => (
        <li key={item.key} className="stage-grain inline-flex w-max max-w-[22rem] items-center gap-2 rounded-hud border border-brass/45 bg-panel/92 px-3 py-1.5 text-2xs text-soft-foreground shadow-[0_6px_18px_#000b]">
          <span className="font-medium tracking-wide">{item.text}</span>
          {item.roll && <span className="font-mono tabular-nums text-accent-soft">{item.roll}</span>}
          {item.good !== undefined && <span className={cn("font-display font-medium tracking-wide", item.good ? "text-roll-success" : "text-roll-failure")}>{item.good ? "Success" : "Failure"}</span>}
        </li>
      ))}
    </ul>
  )
}

function Switch({ kind, label, tip, keys, on, disabled, compact, onClick }: { kind: keyof typeof GLYPH; label: string; tip: string; keys: string; on: boolean; disabled?: boolean; compact: boolean; onClick: () => void }) {
  return (
    <Tip label={`${tip} Press ${keys}.`}>
      <Button
        variant="plain"
        type="button"
        aria-pressed={on}
        aria-keyshortcuts={keys}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          "pointer-events-auto stage-navy inline-flex items-center gap-1.5 rounded-hud border font-medium tracking-wide uppercase transition-[color,background-color,border-color,scale] duration-150 ease-snap focus-visible:outline-2 focus-visible:outline-accent active:scale-[0.97] disabled:opacity-50",
          compact ? "px-2 py-1.5 text-4xs" : "px-2.5 py-1.5 text-3xs",
          on ? "border-accent text-accent" : "border-brass/45 text-soft-foreground not-disabled:hover:border-accent not-disabled:hover:text-accent"
        )}
      >
        <Glyph kind={kind} className="size-3.5" />
        {label}
      </Button>
    </Tip>
  )
}

/** How a hero goes, by the action card while they may move: the view from above, a leap, and going unseen. */
export function StepBar({
  move,
  jump,
  sneak,
  disabled,
  compact = false,
  onMove,
  onJump,
  onSneak,
}: {
  move: boolean
  jump: boolean
  sneak: boolean
  disabled?: boolean
  compact?: boolean
  onMove: () => void
  onJump: () => void
  onSneak: () => void
}) {
  return (
    <div role="group" aria-label="Move" className="flex items-center gap-1.5 font-sans">
      <Switch kind="walk" label="Move" keys="V" tip="Look down on where you can go. Click the ground to walk there." on={move} disabled={disabled} compact={compact} onClick={onMove} />
      <Switch kind="jump" label="Jump" keys="F" tip="Pick a spot or a window to leap to." on={jump} disabled={disabled} compact={compact} onClick={onJump} />
      <Switch kind="sneak" label="Sneak" keys="G" tip="Go unseen. A Stealth check is rolled as you move." on={sneak} disabled={disabled} compact={compact} onClick={onSneak} />
    </div>
  )
}

/** The mark on a window near the hero while Jump is chosen: bright where they can leap through it. */
export function LeapMark({ label, lit, refused, onClick, onHover }: { label: string; lit: boolean; /** Why it is out of reach, which leaves it dim. */ refused?: string; onClick: () => void; onHover: (over: boolean) => void }) {
  return (
    <Button
      variant="plain"
      type="button"
      aria-label={refused ? `${label}. ${refused}` : `Jump through the ${label}`}
      aria-disabled={refused ? true : undefined}
      onClick={onClick}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      className="pointer-events-auto group grid size-9 place-items-center rounded-hud focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span
        className={cn(
          "stage-navy grid size-6 rotate-45 place-items-center rounded-hud border transition-[border-color,color,scale] duration-150 ease-snap",
          refused
            ? cn("scale-80 border-brass/40 text-muted-foreground", lit ? "opacity-100" : "opacity-55")
            : lit
              ? "scale-110 border-accent text-accent"
              : "border-roll-critical/70 text-roll-critical group-hover:border-accent"
        )}
      >
        <Glyph kind="jump" className="size-3.5 -rotate-45" />
      </span>
    </Button>
  )
}
