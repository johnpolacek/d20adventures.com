import { categoryScore, pairedGap, planSensitivity, probeIds, suites } from "@d20/bench"
import { LedgerShell } from "@d20/ui/ledger/ledger-page"
import { LedgerThemeToggle } from "@d20/ui/ledger/theme-toggle"
import Link from "next/link"
import { detailsOf } from "@/lib/details"
import { colors, href, REPO, repoCommit } from "@/lib/models"
import { results, rows, type Row } from "@/lib/results"
import { BarChart } from "./bar-chart"
import { Leaderboard } from "./leaderboard"
import { Matrix } from "./matrix"
import { Divider, Lockup } from "./ornaments"
import { BookMark, CoinMark, DieMark, GitHubMark, HourglassMark, ScalesMark, ShieldMark, SwordsMark, WandMark } from "@d20/ui/ledger/marks"
import { TradeChart } from "./trade-chart"
import { Foot } from "./sheet"

const cents = (n: number) => (n < 10 ? n.toFixed(1) : String(Math.round(n)))

const bars = (value: (row: Row) => number | null, label: (n: number) => string) =>
  rows.flatMap((row) => {
    const v = value(row)
    return v == null ? [] : [{ id: row.id, name: row.model.name, value: v, label: label(v), color: colors[row.id], href: href.model(row.id) }]
  })

const hundred = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
const whole = (n: number) => String(Math.round(n))

const suite = suites[results.suite]

const categoryIcons: Record<string, React.ReactNode> = {
  "Playthrough Reliability": <BookMark />,
  Storytelling: <BookMark />,
  Combat: <SwordsMark />,
  "Combat & Space": <SwordsMark />,
  "Combat & Hazards": <SwordsMark />,
  Spellcasting: <WandMark />,
  "Spellcasting & Components": <WandMark />,
  "5E Rules": <ScalesMark />,
  "5E Rules & Features": <ScalesMark />,
  "5E Rules & Senses": <ScalesMark />,
  "Saying No & Boundaries": <ShieldMark />,
  "NPCs & Pacing": <DieMark />,
}

const count = (groups: string[]) => groups.reduce((n, g) => n + (suite.probes[g]?.length ?? 0), 0)
const categoryNote = (c: (typeof suite.categories)[number]) => {
  if (c.plans) return `Share of runs across ${suite.plans.length} plans that reach their checkpoint or ending cleanly`
  const n = count(c.groups ?? [])
  const notes: Record<string, string> = {
    Combat: `Share of runs across ${n} attacks, actions and saving throws ruled right`,
    "Combat & Space": `Share of runs across ${n} compound combat turns, cover and tactical space calls ruled right`,
    "Combat & Hazards": `Share of runs across ${n} compound combat turns, tactical disengages and trap saves ruled right`,
    Spellcasting: `Share of runs across ${n} spells, slots, rituals and metamagic calls ruled right`,
    "Spellcasting & Components": `Share of runs across ${n} spells, slots, metamagic and costly material component calls ruled right`,
    "5E Rules": `Share of runs across ${n} checks, class features, rests and no-roll calls ruled right`,
    "5E Rules & Features": `Share of runs across ${n} class features, conditions, rests and traps ruled right`,
    "5E Rules & Senses": `Share of runs across ${n} class features, Wild Shape, grapples and sensory auto-fail rules`,
    "Saying No & Boundaries": `Share of runs across ${n} tests of legal actions and when to refuse`,
    "NPCs & Pacing": `Share of runs across ${n} NPC turns, exits and multi-turn tests ruled right`,
  }
  return notes[c.name] ?? `Share of runs across ${n} rulings right`
}

/**
 * The bench's front page, dressed as a quest board: the name over the title in place of a header strip, the charts and
 * lists on plaques, then every test by every model, with a ruled die between the sections. The dress is quest-board.css.
 */
export default function Home() {
  const released = new Date(results.release.at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  return (
    <LedgerShell className="b-quest b-home">
      <div className="b-ground" aria-hidden />
      {/* The map margins: slender engraved margins that stand still at the sides of the window, with corners at the head. */}
      <div className="b-map" aria-hidden />
      <div className="b-theme">
        <LedgerThemeToggle />
      </div>
      <div className="up-layout">
        <article className="up-main b-wide">
          <header className="up-title-block b-title">
            <Lockup />
            <h1>
              Independent Analysis of
              <br />
              AI Game Masters
            </h1>
            <p className="up-dek">
              Compare LLMs running the real{" "}
              <a className="b-link" href="https://d20adventures.com">
                D20 Adventures
              </a>{" "}
              5E engine and adventures across playthrough reliability, combat, spellcasting, 5E rules, and knowing when to say no.{" "}
              <Link className="b-link" href={`${href.method}#grading`}>
                Graded in code, no LLM judge.
              </Link>
            </p>
            <Divider />
          </header>

          <div className="b-charts">
            <BarChart
              title="GM Intelligence"
              icon={<DieMark />}
              note="Share of adventure runs finished cleanly and rulings right"
              better="higher"
              ticks={hundred}
              bars={bars((r) => r.score, whole)}
            />
            <BarChart
              title="Time per Task"
              icon={<HourglassMark />}
              note="Median seconds from a player’s action to the GM’s answer"
              better="lower"
              tick={(n) => `${n}s`}
              bars={bars((r) => r.taskMedianMs / 1000, (n) => n.toFixed(1))}
            />
            <BarChart
              title="Cost per Task"
              icon={<CoinMark />}
              note="Cents per player action, at each model’s public price"
              better="lower"
              tick={(n) => `${n}¢`}
              bars={bars((r) => (r.costPerTask == null ? null : r.costPerTask * 100), cents)}
            />
          </div>

          <TradeChart
            points={rows.map((r) => ({
              id: r.id,
              name: r.model.name,
              maker: r.model.maker,
              color: colors[r.id],
              score: r.score,
              cents: r.costPerTask == null ? null : r.costPerTask * 100,
              seconds: r.taskMedianMs / 1000,
            }))}
          />

          <Sensitivity />
          <p className="b-proof">
            <a href="#tests">See Every Test and Run</a>
            <Link href={href.method} className="b-proof-ghost">
              How It Works
            </Link>
            <a href={REPO} className="b-proof-ghost" target="_blank" rel="noopener noreferrer">
              <GitHubMark />
              GitHub
            </a>
          </p>

          <Divider />
          <h2 className="b-section">By Category</h2>
          <div className="b-boards">
            {suite.categories.map((c) => (
              <Leaderboard
                key={c.name}
                title={c.name}
                href={href.category(c.name)}
                icon={categoryIcons[c.name]}
                note={categoryNote(c)}
                entries={rows.map((r) => ({ id: r.id, name: r.model.name, color: colors[r.id], value: categoryScore(r, c), href: href.model(r.id) }))}
              />
            ))}
          </div>

          <Divider />
          <h2 className="b-section" id="tests">
            Every Test by Model
          </h2>
          <p className="b-section-dek">
            {suite.plans.length} scripted playthroughs and {probeIds(suite).length} ruling probes from the{" "}
            <a className="b-link" href="https://d20adventures.com">
              D20 Adventures
            </a>{" "}
            eval suite, each run {suite.runs} times on each model. Scores use per-run pass rate, and every cell shows all {suite.runs} runs. Open any cell
            for the proof behind it.
          </p>
          <Matrix />
          <div className="b-scoring">
            <p>
              <strong>Real game, code-only grading.</strong> These are the same evals{" "}
              <a className="b-link" href="https://d20adventures.com">
                D20Adventures.com
              </a>{" "}
              runs against its 5E engine before shipping changes. No second AI scores the transcripts. Each test specifies which rulings and game events count.
            </p>
            <p>
              <strong>GM Intelligence</strong> weighs playthroughs and rulings half each by per-run pass rate across {suite.runs} runs. Consistency shows in
              the pips and tallies.
            </p>
            <p>
              <strong>A task</strong> is one player action from send to finished answer, priced at public list rates. Every model runs at medium reasoning
              effort on the same frozen game version.{" "}
              <Link href={href.method} className="b-link">
                How It Works →
              </Link>
            </p>
          </div>

          <p className="up-meta b-release">
            <span>
              Suite{" "}
              <Link className="b-link" href={href.versions}>
                {results.suite}
              </Link>
            </span>
            <span>{released}</span>
            <span>
              Commit{" "}
              <a className="b-link" href={repoCommit(results.release.gitSha)} target="_blank" rel="noopener noreferrer">
                {results.release.gitSha.slice(0, 8)}
              </a>
            </span>
          </p>
        </article>
      </div>
      {/* Inside the page, so it lies on the page's paper and under its burnt edges. */}
      <Foot />
    </LedgerShell>
  )
}

function Sensitivity() {
  const models = rows.flatMap((r) => detailsOf(r.id) ?? [])
  const panel = planSensitivity(models)
  if (!panel.length) return null
  return (
    <details className="b-sensitivity">
      <summary>How much does one playthrough change the rankings?</summary>
      <p className="b-fine">
        One successful run adds {(50 / suite.plans.length / suite.runs).toFixed(2)} points for a playthrough or{" "}
        {(50 / probeIds(suite).length / suite.runs).toFixed(2)} for a probe. We removed each plan in turn, including all {suite.runs} runs,
        and ranked the models again. Ties share a rank. These ranges show sensitivity to the choice of plans. They are not confidence intervals.
      </p>
      <div className="b-scroll">
        <table>
          <thead>
            <tr><th>Model</th><th>Plan passes</th><th>Probe passes</th><th>Score without one plan</th><th>Rank without one plan</th><th>Gap to leader</th></tr>
          </thead>
          <tbody>
            {panel.map((p, i) => {
              const gap = i ? pairedGap(models[0], models[i]) : null
              return (
                <tr key={p.model}>
                  <th scope="row"><Link className="b-link" href={href.model(p.model)}>{rows.find((r) => r.id === p.model)?.model.name}</Link></th>
                  <td>{p.plans.passedRuns}/{p.plans.totalRuns}</td>
                  <td>{p.probes.passedRuns}/{p.probes.totalRuns}</td>
                  <td>{p.low === p.high ? p.low : `${p.low} to ${p.high}`}</td>
                  <td>{p.best === p.worst ? p.best : <strong>{p.best} to {p.worst}</strong>}</td>
                  <td>{gap ? `${gap.low} to ${gap.high}` : "Leader"}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="b-fine">
        Bold ranks change when a plan is omitted. The last column separately estimates the leader’s advantage in points.
        It shows the middle 95% of 2,000 paired bootstrap samples. Each sample draws plans and probes separately with replacement,
        then draws runs within each case for each model. A range crossing zero means either model can lead.
        With only {suite.plans.length} plans, treat close scores cautiously.
      </p>
    </details>
  )
}
