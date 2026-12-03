import type { ReactNode } from "react"
import { cn } from "../utils"

// The die from the front: six outer points and the facing triangle's three corners.
const die = {
  t: [60, 6],
  ur: [106.8, 33],
  lr: [106.8, 87],
  b: [60, 114],
  ll: [13.2, 87],
  ul: [13.2, 33],
  it: [60, 36],
  il: [30, 79],
  ir: [90, 79],
}

const dieEdges = [
  [die.t, die.it],
  [die.ul, die.it],
  [die.ur, die.it],
  [die.ul, die.il],
  [die.ll, die.il],
  [die.b, die.il],
  [die.b, die.ir],
  [die.lr, die.ir],
  [die.ur, die.ir],
]
const dieInside = `M${[die.it, die.il, die.ir].join(" ")}Z${dieEdges.map(([from, to]) => `M${from} ${to}`).join("")}`
const dieOutline = `M${[die.t, die.ur, die.lr, die.b, die.ll, die.ul].join(" ")}Z`

/** A hairline out to both edges of its column, fading at its ends, with a line-drawn d20 at the middle. */
export function LedgerDivider({ className }: { className?: string }) {
  return (
    <div className={cn("up-rule", className)} aria-hidden>
      <i />
      <svg viewBox="0 0 120 120" width="26" height="26" fill="none" stroke="currentColor" strokeLinejoin="round">
        <path d={dieInside} strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
        <path d={dieOutline} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
      </svg>
      <i />
    </div>
  )
}

/** A riveted Ledger plaque with a crimson cloth ribbon for its name and an optional right-side header slot. */
export function LedgerPlaque({
  title,
  icon,
  note,
  id,
  aside,
  className,
  children,
}: {
  title: ReactNode
  icon?: ReactNode
  note?: ReactNode
  id?: string
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cn("up-plaque", className)} id={id}>
      <header>
        <h2 className="up-ribbon">
          {icon && (
            <span className="up-mark-icon" aria-hidden>
              {icon}
            </span>
          )}
          {title}
        </h2>
        {aside && <div className="up-plaque-aside">{aside}</div>}
        {note && <p className="up-plaque-note">{note}</p>}
      </header>
      {children}
    </section>
  )
}

/** Two equal-height plaques side by side, optionally joined by a wax or parchment seal on the seam between them. */
export function LedgerSplit({
  seam,
  className,
  children,
}: {
  seam?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn("up-split", className)}>
      {children}
      {seam != null && (
        <LedgerSeal tone="paper" size="lg" className="up-split-seam" aria-hidden>
          {seam}
        </LedgerSeal>
      )}
    </div>
  )
}

/** A wax seal badge: crimson by default, gold for a leader or count, or paper for a seam emblem. */
export function LedgerSeal({
  tone = "crimson",
  size = "md",
  className,
  children,
  ...rest
}: {
  tone?: "crimson" | "gold" | "paper"
  size?: "sm" | "md" | "lg"
  className?: string
  children: ReactNode
  "aria-hidden"?: boolean
}) {
  return (
    <span
      className={cn(
        "up-seal",
        tone === "gold" && "is-gold",
        tone === "paper" && "is-paper",
        size === "sm" && "is-sm",
        size === "lg" && "is-lg",
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  )
}

/** A shield-shaped color swatch, used beside a named item on plaques, charts and leaderboards. */
export function LedgerSwatch({ color, className }: { color: string; className?: string }) {
  return <span className={cn("up-shield", className)} style={{ background: color }} aria-hidden />
}

export type VerdictStatus = "pass" | "flaky" | "fail"

const defaultVerdictWords: Record<VerdictStatus, string> = {
  pass: "Right every run",
  flaky: "Right on some runs",
  fail: "Wrong every run",
}

/** A row of run seals: filled green for a pass, crimson struck ring for a fail. */
export function LedgerPips({
  runs,
  label,
  className,
}: {
  runs: { pass: boolean }[]
  label?: string
  className?: string
}) {
  const right = runs.filter((r) => r.pass).length
  return (
    <span className={cn("up-pips", className)} role="img" aria-label={label ?? `Right on ${right} of ${runs.length} runs`}>
      {runs.map((r, i) => (
        <i key={i} className={r.pass ? "is-pass" : "is-fail"} />
      ))}
    </span>
  )
}

/** Colored verdict label matching LedgerPips. */
export function LedgerVerdict({
  status,
  labels = defaultVerdictWords,
  className,
}: {
  status: VerdictStatus
  labels?: Record<VerdictStatus, string>
  className?: string
}) {
  return <span className={cn("up-verdict", `is-${status}`, className)}>{labels[status]}</span>
}

export type StatTile = {
  label: string
  value: ReactNode
  note?: ReactNode
  icon?: ReactNode
}

/** A row of riveted stat tiles: line mark, uppercase label, brass display figure, and muted caption. */
export function LedgerTiles({ tiles, className }: { tiles: StatTile[]; className?: string }) {
  return (
    <dl className={cn("up-tiles", className)}>
      {tiles.map((tile) => (
        <div key={tile.label}>
          {tile.icon && (
            <span className="up-mark-icon" aria-hidden>
              {tile.icon}
            </span>
          )}
          <dt>{tile.label}</dt>
          <dd>
            <b>{tile.value}</b>
            {tile.note && <span>{tile.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Double chevron icon for stepping to a previous or next sheet beside a kicker. */
export function LedgerChevrons({ back }: { back?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={back ? "M8.5 3.5 4 8l4.5 4.5M13 3.5 8.5 8l4.5 4.5" : "M3 3.5 7.5 8 3 12.5M7.5 3.5 12 8l-4.5 4.5"} />
    </svg>
  )
}

/** A previous or next chevron link beside a kicker, easing toward where it leads on hover. */
export function LedgerStep({
  href,
  title,
  back,
  onClick,
}: {
  href?: string
  title?: string
  back?: boolean
  onClick?: () => void
}) {
  const dir = back ? "prev" : "next"
  const ariaLabel = title ? `${back ? "Previous" : "Next"}: ${title}` : back ? "Previous" : "Next"
  if (!href && !onClick) return <span className="up-step" aria-hidden />
  if (onClick && !href) {
    return (
      <button type="button" className="up-step" data-dir={dir} title={title} aria-label={ariaLabel} onClick={onClick}>
        <LedgerChevrons back={back} />
      </button>
    )
  }
  return (
    <a className="up-step" href={href} rel={dir} data-dir={dir} title={title} aria-label={ariaLabel}>
      <LedgerChevrons back={back} />
    </a>
  )
}
