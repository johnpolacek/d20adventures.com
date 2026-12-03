import { categoryScore, probeIds, suites } from "@d20/bench"
import { LedgerShell } from "@d20/ui/ledger/ledger-page"
import { LedgerThemeToggle } from "@d20/ui/ledger/theme-toggle"
import Link from "next/link"
import { colors, href } from "@/lib/models"
import { results, rows, type Row } from "@/lib/results"
import { BarChart } from "./bar-chart"
import { Leaderboard } from "./leaderboard"
import { Matrix } from "./matrix"
import { Divider, Lockup } from "./ornaments"
import { BookMark, CoinMark, DieMark, HourglassMark, ScalesMark, ShieldMark, SwordsMark, WandMark } from "./icons"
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
  Storytelling: <BookMark />,
  Combat: <SwordsMark />,
  "Combat & Space": <SwordsMark />,
  Spellcasting: <WandMark />,
  "5E Rules": <ScalesMark />,
  "5E Rules & Features": <ScalesMark />,
  "GM Spine & Boundaries": <ShieldMark />,
}

const count = (groups: string[]) => groups.reduce((n, g) => n + (suite.probes[g]?.length ?? 0), 0)
const categoryNote = (c: (typeof suite.categories)[number]) => {
  if (c.plans) return `Share of runs across ${suite.plans.length} adventures that reach their ending cleanly`
  const n = count(c.groups ?? [])
  const notes: Record<string, string> = {
    Combat: `Share of runs across ${n} attacks, actions and saving throws ruled right`,
    "Combat & Space": `Share of runs across ${n} compound combat turns, cover and tactical space calls ruled right`,
    Spellcasting: `Share of runs across ${n} spells, slots, rituals and metamagic calls ruled right`,
    "5E Rules": `Share of runs across ${n} checks, class features, rests and no-roll calls ruled right`,
    "5E Rules & Features": `Share of runs across ${n} class features, conditions, rests and traps ruled right`,
    "GM Spine & Boundaries": `Share of runs across ${n} fixed-price limits, unowned gear, impossible feats and NPC attitudes held firm`,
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
    <LedgerShell className="b-quest">
      <div className="b-ground" aria-hidden />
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
            <p className="up-dek">Compare LLMs acting as RPG game masters across storytelling, combat, spellcasting, 5E rules and GM spine.</p>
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

          <p className="b-proof">
            <a href="#tests">See Every Test and Run</a>
            <Link href={href.method} className="b-proof-ghost">
              How the Tests Work
            </Link>
          </p>

          <Divider />
          <h2 className="b-section">By Category</h2>
          <div className="b-boards">
            {suite.categories.map((c) => (
              <Leaderboard
                key={c.name}
                title={c.name}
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
            {suite.plans.length} scripted playthroughs of the game’s real adventures and {probeIds(suite).length} player actions the GM must rule on, each run{" "}
            {suite.runs} times on each model. Headline and category scores measure per-run pass rate; every cell shows all {suite.runs} runs. Open any cell for the proof behind it.
          </p>
          <Matrix />
          <div className="b-scoring">
            <p>
              <strong>GM Intelligence</strong> weighs playthroughs and rulings half each, scored by per-run pass rate across all {suite.runs} runs. Consistency across runs shows in the pips and tallies.
            </p>
            <p>
              <strong>A task</strong> is one player action the GM resolves, such as “I attack the goblin.” Time runs from the action to the GM’s finished
              answer. Cost is tokens used times each model’s public price.
            </p>
            <p>
              Every model runs at medium effort, on the same version of the game and the same machine.{" "}
              <Link href={href.method} className="b-link">
                Read how the tests are sourced and graded →
              </Link>
            </p>
          </div>

          <p className="up-meta b-release">
            <span>Suite {results.suite}</span>
            <span>{released}</span>
            <span>Commit {results.release.gitSha.slice(0, 8)}</span>
          </p>
        </article>
      </div>
      {/* Inside the page, so it lies on the page's paper and under its burnt edges. */}
      <Foot />
    </LedgerShell>
  )
}
