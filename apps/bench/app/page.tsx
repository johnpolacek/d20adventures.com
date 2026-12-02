import { benchV1, probeIds } from "@d20/bench"
import { LedgerShell } from "@d20/ui/ledger/ledger-page"
import { results, rows, type Row } from "@/lib/results"
import { BarChart } from "./bar-chart"
import { CoinMark, DieMark, HourglassMark } from "./icons"
import { TradeChart } from "./trade-chart"

const cents = (n: number) => (n < 10 ? n.toFixed(1) : String(Math.round(n)))

// Each model's color, the same in every chart: one muted ink for each maker, darkest for its top model, so a maker's
// models read as a family in the bars and share a line in the chart below them.
const colors: Record<string, string> = {
  "claude-opus": "#7a2a2e",
  "claude-sonnet": "#a8483f",
  "claude-haiku": "#c98572",
  "gpt-sol": "#8f6420",
  "gpt-luna": "#c49a52",
  grok: "#2c625d",
  "grok-fast": "#6b9f97",
  "gemini-neon": "#2e4a70",
  "gemini-hydrogen": "#7189b2",
}

const bars = (value: (row: Row) => number | null, label: (n: number) => string) =>
  rows.flatMap((row) => {
    const v = value(row)
    return v == null ? [] : [{ id: row.id, name: row.model.name, value: v, label: label(v), color: colors[row.id] }]
  })

const hundred = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
const whole = (n: number) => String(Math.round(n))

export default function Home() {
  const released = new Date(results.release.at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  return (
    <LedgerShell>
      <div className="up-layout">
        <article className="up-main b-wide">
          <header className="up-title-block">
            <h1>
              Independent Analysis of
              <br />
              AI Game Masters
            </h1>
            <p className="up-dek">Compare LLMs acting as RPG game masters across GM intelligence, time per task and cost per task.</p>
            <p className="up-meta">
              <span>Suite {results.suite}</span>
              <span>{released}</span>
              <span>Commit {results.release.gitSha.slice(0, 8)}</span>
            </p>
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

          <section className="up-prose">
            <h2>How It’s Scored</h2>
            <ul>
              <li>
                <strong>GM Intelligence:</strong> {benchV1.plans.length} scripted playthroughs of the game’s real adventures, which must reach their
                ending, and {probeIds(benchV1).length} player actions the GM must rule on: attacks, spells, checks and when no roll is needed. Each half
                counts the same.
              </li>
              <li>Each one runs {benchV1.runs} times. It counts only when every run is right.</li>
              <li>
                <strong>Task:</strong> one player action the GM resolves, such as “I attack the goblin.” Time runs from the action to the GM’s finished
                answer.
              </li>
              <li>
                <strong>Cost:</strong> tokens used times each model’s public price.
              </li>
              <li>Every model runs at medium effort, on the same commit and the same machine.</li>
            </ul>
          </section>
        </article>
      </div>
    </LedgerShell>
  )
}
