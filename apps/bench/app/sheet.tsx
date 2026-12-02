import { LedgerShell } from "@d20/ui/ledger/ledger-page"
import { LedgerThemeToggle } from "@d20/ui/ledger/theme-toggle"
import Link from "next/link"
import type { ReactNode } from "react"
import { colors, href } from "@/lib/models"
import type { Status } from "@/lib/details"
import { Lockup } from "./ornaments"
import "./quest-board.css"
import "./detail.css"

/** The page's footer, inside the page so it lies on the page's paper. */
export function Foot() {
  return (
    <footer className="b-foot">
      <nav>
        <Link href="/">Leaderboard</Link>
        <Link href={href.tests}>Every Test and Run</Link>
        <a href="https://d20adventures.com">Play D20 Adventures</a>
        <a href="https://github.com/johnpolacek/d20adventures.com">The Tests Are Public</a>
      </nav>
    </footer>
  )
}

export type Crumb = { label: string; href?: string }

/**
 * A page behind the leaderboard, in the same Quest Board dress: the name small at the head, the way back, then the
 * page's title and what it holds.
 */
export function Sheet({ crumbs, kicker, title, dek, children }: { crumbs: Crumb[]; kicker?: ReactNode; title: ReactNode; dek?: ReactNode; children: ReactNode }) {
  return (
    <LedgerShell className="b-quest b-detail">
      <div className="b-ground" aria-hidden />
      <div className="b-theme">
        <LedgerThemeToggle />
      </div>
      <div className="up-layout">
        <article className="up-main b-wide">
          <header className="b-masthead">
            <Lockup />
          </header>
          <nav className="b-crumbs" aria-label="Breadcrumb">
            <ol>
              <li>
                <Link href="/">Leaderboard</Link>
              </li>
              {crumbs.map((c) => (
                <li key={c.label}>{c.href ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}</li>
              ))}
            </ol>
          </nav>
          <header className="b-head">
            {kicker && <p className="b-kicker">{kicker}</p>}
            <h1>{title}</h1>
            {dek && <p className="up-dek">{dek}</p>}
          </header>
          {children}
        </article>
      </div>
      <Foot />
    </LedgerShell>
  )
}

const words: Record<Status, string> = { pass: "Right every run", flaky: "Right on some runs", fail: "Wrong every run" }

/** A case's runs as a row of marks, in run order: filled for a run that was right, crossed for one that was wrong. */
export function Pips({ runs, label }: { runs: { pass: boolean }[]; label?: string }) {
  const right = runs.filter((r) => r.pass).length
  return (
    <span className="b-pips" role="img" aria-label={label ?? `Right on ${right} of ${runs.length} runs`}>
      {runs.map((r, i) => (
        <i key={i} className={r.pass ? "is-pass" : "is-fail"} />
      ))}
    </span>
  )
}

/** How a case's runs went, in a word or three. */
export function Verdict({ status }: { status: Status }) {
  return <span className={`b-verdict is-${status}`}>{words[status]}</span>
}

/** A model by name, with its color as on the charts, linked to its page. */
export function ModelName({ id, name, link = true }: { id: string; name: string; link?: boolean }) {
  const inner = (
    <>
      <span className="b-dot" style={{ background: colors[id] }} aria-hidden />
      {name}
    </>
  )
  return link ? (
    <Link className="b-model" href={href.model(id)}>
      {inner}
    </Link>
  ) : (
    <span className="b-model">{inner}</span>
  )
}

/** A plaque with a ribbon for its name, as the leaderboard's lists have. */
export function Plaque({ title, id, aside, children }: { title: ReactNode; id?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="b-plaque" id={id}>
      <header>
        <h2>{title}</h2>
        {aside && <div className="b-plaque-aside">{aside}</div>}
      </header>
      {children}
    </section>
  )
}
