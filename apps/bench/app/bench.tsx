import { benchV1, categoryScore, probeIds } from "@d20/bench"
import { LedgerShell } from "@d20/ui/ledger/ledger-page"
import { LedgerThemeToggle } from "@d20/ui/ledger/theme-toggle"
import { results, rows, type Row } from "@/lib/results"
import { BarChart } from "./bar-chart"
import { Leaderboard } from "./leaderboard"
import { Champions, Crest, Divider, Flourish, GroundSheet, Lockup, LookNav, roman, type Ground, type Look, type Mark, type Rule } from "./looks/ornaments"
import { BookMark, CoinMark, DieMark, HourglassMark, ScalesMark, SwordsMark, WandMark } from "./icons"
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
 * The bench's one page. `look` dresses it in one of the design explorations under /looks, each a step further into
 * the game's fantasy than the last, and `ground` lays a texture under the fourth. `mark` drops the header strip and
 * sets the name over the title, with the die in that treatment, and `rule` swaps the look's flourish for a plainer,
 * wider rule. Without them the page is plain Ledger. `explore` adds the switcher between explorations, which the home
 * page leaves off.
 */
export function Bench({ look, ground, mark, rule, explore }: { look?: Look; ground?: Ground; mark?: Mark; rule?: Rule; explore?: boolean }) {
  const parting = rule ? <Divider rule={rule} /> : look ? <Flourish look={look} /> : null
  const released = new Date(results.release.at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  return (
    <LedgerShell className={look ? `b-look b-look-${look}${ground ? ` b-on-${ground}` : ""}${mark ? " b-nobar" : ""}` : undefined}>
      {ground && <GroundSheet ground={ground} />}
      {mark && (
        <div className="b-theme">
          <LedgerThemeToggle />
        </div>
      )}
      <div className="up-layout">
        <article className="up-main b-wide">
          <header className="up-title-block b-title">
            {mark ? <Lockup mark={mark} /> : look === 4 && <Crest />}
            <h1>
              Independent Analysis of
              <br />
              AI Game Masters
            </h1>
            <p className="up-dek">Compare LLMs acting as RPG game masters across storytelling, combat, spellcasting and 5E rules.</p>
            {parting}
          </header>

          {look === 3 && <Champions rows={rows.slice(0, 3)} of={rows.length} categories={benchV1.categories} />}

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

          {(look === 2 || look === 4) && parting}
          <h2 className="b-section">By Category</h2>
          <div className="b-boards">
            {benchV1.categories.map((c) => (
              <Leaderboard
                key={c.name}
                title={c.name}
                icon={categoryIcons[c.name]}
                note={categoryNotes[c.name]}
                numeral={look === 2 ? roman : undefined}
                entries={rows.map((r) => ({ id: r.id, name: r.model.name, color: colors[r.id], value: categoryScore(r, c) }))}
              />
            ))}
          </div>

          {(look === 2 || look === 4) && parting}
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

          <p className="up-meta b-release">
            <span>Suite {results.suite}</span>
            <span>{released}</span>
            <span>Commit {results.release.gitSha.slice(0, 8)}</span>
          </p>
        </article>
      </div>
      {look && explore && <LookNav look={look} ground={ground} mark={mark} rule={rule} />}
    </LedgerShell>
  )
}
