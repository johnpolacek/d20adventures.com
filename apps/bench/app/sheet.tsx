import { LedgerShell } from "@d20/ui/ledger/ledger-page"
import { LedgerThemeToggle } from "@d20/ui/ledger/theme-toggle"
import Link from "next/link"
import type { ReactNode } from "react"
import { colors, href, REPO } from "@/lib/models"
import type { Status } from "@/lib/details"
import headers from "@/lib/headers.json"
import { GitHubMark } from "@d20/ui/ledger/marks"
import { Lockup } from "./ornaments"
import "./quest-board.css"
import "./detail.css"

/** The page's footer, inside the page so it lies on the page's paper. */
export function Foot() {
  return (
    <footer className="b-foot">
      <nav>
        <Link href="/">Leaderboard</Link>
        <Link href={href.models}>Models</Link>
        <Link href={href.playthroughs}>Playthroughs</Link>
        <Link href={href.tests}>Ruling Tests</Link>
        <Link href={href.method}>How It Works</Link>
        <Link href={href.versions}>Versions</Link>
        <a href="https://d20adventures.com">Play D20 Adventures</a>
        <a href={REPO} target="_blank" rel="noopener noreferrer">
          <GitHubMark />
          GitHub
        </a>
      </nav>
    </footer>
  )
}

// The pages with a header engraving drawn, each at public/images/headers/<name>.avif, AVIF for the fine linework at half the weight of WebP.
const drawn = new Set<string>(headers)

const art = (name: string) => (drawn.has(name) ? `/images/headers/${name}.avif` : undefined)

/** The engravings that head every test page and every model page, once drawn. */
export const headerArt = { tests: art("tests"), models: art("models") }

/** A test page's own engraving of its moment, where one is drawn, or the one all tests share. */
export const testArt = (id: string) => art(id) ?? headerArt.tests

/** A plan's header engraving: its first adventure's, where one is drawn. */
export const adventureArt = (adventures: { id: string }[]) => art(adventures[0].id)

/**
 * A page behind the leaderboard, in the same Quest Board dress: the name at the head as the leaderboard wears it, and
 * a link back to it, then the page's title and what it holds.
 */
type Step = { href: string; title: string }

/** A double chevron, pointing back or on. */
function Chevrons({ back }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={back ? "M8.5 3.5 4 8l4.5 4.5M13 3.5 8.5 8l4.5 4.5" : "M3 3.5 7.5 8 3 12.5M7.5 3.5 12 8l-4.5 4.5"} />
    </svg>
  )
}

/** A step to the page before or after, beside the kicker, or a blank of the same width so the kicker stays centered. */
function StepLink({ step, back }: { step?: Step; back?: boolean }) {
  if (!step) return <span className="b-step" aria-hidden />
  return (
    <Link className="b-step" href={step.href} rel={back ? "prev" : "next"} title={step.title} aria-label={`${back ? "Previous" : "Next"}: ${step.title}`}>
      <Chevrons back={back} />
    </Link>
  )
}

export function Sheet({
  art,
  kicker,
  title,
  dek,
  prev,
  next,
  children,
}: {
  art?: string
  kicker?: ReactNode
  title: ReactNode
  dek?: ReactNode
  prev?: Step
  next?: Step
  children: ReactNode
}) {
  const steps = prev || next
  return (
    <LedgerShell className="b-quest b-detail">
      <div className="b-ground" aria-hidden />
      {/* A pen and ink engraving across the head of the page, behind the name and the title. */}
      {art && (
        <div className="b-art" aria-hidden>
          <img src={art} alt="" width={2172} height={724} />
        </div>
      )}
      <div className="b-theme">
        <LedgerThemeToggle />
      </div>
      <div className="up-layout">
        <article className="up-main b-wide">
          <div className={art ? "b-top has-art" : "b-top"}>
            <header className="b-masthead">
              <Lockup />
            </header>
            <header className="b-head">
              {kicker && (
                <p className="b-kicker">
                  {steps && <StepLink step={prev} back />}
                  <span>{kicker}</span>
                  {steps && <StepLink step={next} />}
                </p>
              )}
              <h1>{title}</h1>
              {dek && <p className="up-dek">{dek}</p>}
            </header>
          </div>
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
