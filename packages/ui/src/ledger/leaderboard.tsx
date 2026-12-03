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
  const ranked = [...entries].sort((a, b) => b.value - a.value)
  const link = (to: string, children: ReactNode) => (renderLink ? renderLink(to, children) : <a href={to}>{children}</a>)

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
      <ol>
        {ranked.map((e) => {
          // Tied scores share a rank, and the next rank skips past them.
          const rank = 1 + ranked.filter((o) => Math.round(o.value) > Math.round(e.value)).length
          const pct = max > 0 ? Math.max(0, Math.min(100, (e.value / max) * 100)) : 0
          return (
            <li key={e.id} className={rank === 1 ? "is-top is-lead" : rank <= 3 ? "is-top" : undefined}>
              <span className="up-board-rank">{rank}</span>
              <span className="up-board-who">
                <span className="up-shield" style={{ background: e.color }} aria-hidden />
                {e.href ? link(e.href, e.name) : e.name}
              </span>
              <span className="up-board-track" aria-hidden>
                <span className="up-board-fill" style={{ width: `${pct}%` }} />
              </span>
              <span className="up-board-num">{Math.round(e.value)}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
