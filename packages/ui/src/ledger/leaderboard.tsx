import type { ReactNode } from "react"
import { cn } from "../utils"

export type LeaderboardEntry = {
  id: string
  name: string
  color: string
  value: number
  href?: string
}

/**
 * One measure as a ranked plaque: crimson cloth ribbon title, wax-seal ranks (#1 gold, #2–3 crimson, #4+ etched ring),
 * shield color swatches, recessed bar grooves against the full scale, and tabular monospace scores.
 */
export function LedgerLeaderboard({
  title,
  icon,
  note,
  entries,
  href,
  max = 100,
  className,
  renderLink,
}: {
  title: ReactNode
  icon?: ReactNode
  note?: ReactNode
  entries: LeaderboardEntry[]
  href?: string
  max?: number
  className?: string
  renderLink?: (href: string, children: ReactNode) => ReactNode
}) {
  const ranked = [...entries].sort((a, b) => {
    const aOk = Number.isFinite(a.value)
    const bOk = Number.isFinite(b.value)
    if (aOk && bOk) return b.value - a.value
    if (aOk) return -1
    if (bOk) return 1
    return 0
  })
  const finiteValues = ranked.filter((o) => Number.isFinite(o.value))
  const link = (to: string, children: ReactNode) => (renderLink ? renderLink(to, children) : <a href={to}>{children}</a>)
  const formatScore = (value: number) => {
    if (!Number.isFinite(value)) return "—"
    const rounded = Math.round(value)
    if (Math.abs(rounded) >= 10000) {
      return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(rounded)
    }
    return new Intl.NumberFormat("en-US").format(rounded)
  }

  return (
    <section className={cn("up-board", className)} aria-label={typeof title === "string" ? title : undefined}>
      <header>
        <h3 className="up-ribbon">
          {icon && (
            <span className="up-mark-icon" aria-hidden>
              {icon}
            </span>
          )}
          {href ? link(href, title) : title}
        </h3>
        {note && <p>{note}</p>}
      </header>
      {ranked.length === 0 ? (
        <p className="up-empty">No entries yet.</p>
      ) : (
        <ol>
          {ranked.map((e) => {
            const finite = Number.isFinite(e.value)
            // Tied scores share a rank, and the next rank skips past them. Non-finite scores stay unranked.
            const rank = finite ? 1 + finiteValues.filter((o) => Math.round(o.value) > Math.round(e.value)).length : null
            const pct = finite && max > 0 ? Math.max(0, Math.min(100, (e.value / max) * 100)) : 0
            return (
              <li key={e.id} className={rank === 1 ? "is-top is-lead" : rank !== null && rank <= 3 ? "is-top" : undefined}>
                <span className="up-board-rank">{rank ?? "—"}</span>
                <span className="up-board-who" dir="auto" title={e.name}>
                  <span className="up-shield" style={{ background: e.color }} aria-hidden />
                  <span className="up-board-name">{e.href ? link(e.href, e.name) : e.name}</span>
                </span>
                <span className="up-board-track" aria-hidden>
                  <span className="up-board-fill" style={{ width: `${pct}%` }} />
                </span>
                <span className="up-board-num" title={finite ? new Intl.NumberFormat("en-US").format(e.value) : undefined}>
                  {formatScore(e.value)}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
