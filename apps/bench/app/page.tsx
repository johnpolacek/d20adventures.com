import { benchV1, categoryScore, probeIds } from "@d20/bench"
import { LedgerShell } from "@d20/ui/ledger/ledger-page"
import { LedgerThemeToggle } from "@d20/ui/ledger/theme-toggle"
import { colors, href } from "@/lib/models"
import { results, rows, type Row } from "@/lib/results"
import { BarChart } from "./bar-chart"
import { Leaderboard } from "./leaderboard"
import { Matrix } from "./matrix"
import { Divider, Lockup } from "./ornaments"
import { BookMark, CoinMark, DieMark, HourglassMark, ScalesMark, SwordsMark, WandMark } from "./icons"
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

const categoryIcons: Record<string, React.ReactNode> = {
  Storytelling: <BookMark />,
  Combat: <SwordsMark />,
  Spellcasting: <WandMark />,
  "5E Rules": <ScalesMark />,
}

const count = (groups: string[]) => groups.reduce((n, g) => n + (benchV1.probes[g]?.length ?? 0), 0)
const groupsOf = (name: string) => benchV1.categories.find((c) => c.name === name)?.groups ?? []
const categoryNotes: Record<string, string> = {
  Storytelling: `Percent of ${benchV1.plans.length} adventures run to their ending every time`,
  Combat: `Percent of ${count(groupsOf("Combat"))} attacks, actions and saving throws ruled right every time`,
  Spellcasting: `Percent of ${count(groupsOf("Spellcasting"))} spells, slots and cantrips ruled right every time`,
  "5E Rules": `Percent of ${count(groupsOf("5E Rules"))} checks, class features, rests and no-roll calls ruled right every time`,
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
            <p className="up-dek">Compare LLMs acting as RPG game masters across storytelling, combat, spellcasting and 5E rules.</p>
            <Divider />
          </header>

          <div className="b-charts">
            <BarChart
              title="GM Intelligence"
              icon={<DieMark />}
              note="Adventures finished and rulings right, every run"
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
          </p>

          <Divider />
          <h2 className="b-section">By Category</h2>
          <div className="b-boards">
            {benchV1.categories.map((c) => (
              <Leaderboard
                key={c.name}
                title={c.name}
                icon={categoryIcons[c.name]}
                note={categoryNotes[c.name]}
                entries={rows.map((r) => ({ id: r.id, name: r.model.name, color: colors[r.id], value: categoryScore(r, c), href: href.model(r.id) }))}
              />
            ))}
          </div>

          <Divider />
          <h2 className="b-section" id="tests">
            Every Test by Model
          </h2>
          <p className="b-section-dek">
            {benchV1.plans.length} scripted playthroughs of the game’s real adventures and {probeIds(benchV1).length} player actions the GM must rule on, each run{" "}
            {benchV1.runs} times on each model. A test counts only when every run is right. Open any cell for the runs behind it.
          </p>
          <Matrix />
          <div className="b-scoring">
            <p>
              <strong>GM Intelligence</strong> weighs playthroughs and rulings half each. The number beside a category is the percent of its tests right on
              every run.
            </p>
            <p>
              <strong>A task</strong> is one player action the GM resolves, such as “I attack the goblin.” Time runs from the action to the GM’s finished
              answer. Cost is tokens used times each model’s public price.
            </p>
            <p>Every model runs at medium effort, on the same version of the game and the same machine.</p>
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
