import Link from "next/link"
import type { ReactNode } from "react"

/** `href` is the model's own page, where its runs are. */
export type Entry = { id: string; name: string; color: string; value: number; href?: string }

/**
 * One measure as a ranked list: rank, model, a bar against the full scale and the score. The leader's bar is gold and
 * the top three ranks are set strong, so the order reads at a glance.
 */
export function Leaderboard({
  title,
  icon,
  note,
  entries,
  href,
  max = 100,
}: {
  title: string
  icon: ReactNode
  note: string
  entries: Entry[]
  href?: string
  max?: number
}) {
  const ranked = [...entries].sort((a, b) => b.value - a.value)
  return (
    <section className="b-board" aria-label={title}>
      <header>
        <h3>
          <span className="b-chart-icon" aria-hidden>
            {icon}
          </span>
          {href ? <Link href={href}>{title}</Link> : title}
        </h3>
        <p>{note}</p>
      </header>
      <ol>
        {ranked.map((e) => {
          // Tied scores share a rank, and the next rank skips past them.
          const rank = 1 + ranked.filter((o) => Math.round(o.value) > Math.round(e.value)).length
          return (
          <li key={e.id} className={rank === 1 ? "b-top b-lead" : rank <= 3 ? "b-top" : undefined}>
            <span className="b-rank">{rank}</span>
            <span className="b-who">
              <span className="b-dot" style={{ background: e.color }} aria-hidden />
              {e.href ? <Link href={e.href}>{e.name}</Link> : e.name}
            </span>
            <span className="b-track" aria-hidden>
              <span className="b-fill" style={{ width: `${(e.value / max) * 100}%` }} />
            </span>
            <span className="b-num">{Math.round(e.value)}</span>
          </li>
          )
        })}
      </ol>
    </section>
  )
}
