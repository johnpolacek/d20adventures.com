import { benchV1, probeIds } from "@d20/bench"
import { results, rows, type Row } from "@/lib/results"

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
const percent = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "–")
const thousands = (n: number | null) => (n == null ? "–" : `${(n / 1000).toFixed(1)}k`)
const dollars = (n: number | null) => (n == null ? "–" : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(3)}`)
const tierLabel = { top: "Top", mid: "Mid", low: "Low Price" } as const

function Tally({ right, flaky, total }: { right: number; flaky: number; total: number }) {
  return (
    <>
      <span className="b-num">
        {right}/{total}
      </span>
      {flaky > 0 && <span className="b-sub">{flaky} flaky</span>}
    </>
  )
}

function ModelRow({ row, rank }: { row: Row; rank: number }) {
  return (
    <tr>
      <td className="b-rank">{rank}</td>
      <th scope="row" className="b-model">
        <span className="b-name">{row.model.name}</span>
        <span className="b-sub">
          {row.model.maker} · <span className={`b-tier b-tier-${row.model.tier}`}>{tierLabel[row.model.tier]}</span>
        </span>
      </th>
      <td className="b-score">{row.score.toFixed(1)}</td>
      <td>
        <Tally right={row.plans.everyTime} flaky={row.plans.flaky} total={row.plans.total} />
      </td>
      <td>
        <Tally right={row.probes.everyTime} flaky={row.probes.flaky} total={row.probes.total} />
      </td>
      <td className="b-num">{percent(row.schema.firstTry, row.schema.total)}</td>
      <td className="b-num">{thousands(row.tokensPerScene)}</td>
      <td className="b-num">{dollars(row.costPerScene)}</td>
      <td className="b-num">
        {seconds(row.medianMs)}
        <span className="b-sub">p95 {seconds(row.p95Ms)}</span>
      </td>
    </tr>
  )
}

export default function Home() {
  const released = new Date(results.release.at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  return (
    <main className="b-page">
      {results.sample && (
        <p className="b-banner" role="note">
          <strong>Sample Data.</strong> These scores are made up to build the page. No model has run the bench yet.
        </p>
      )}
      <header className="b-head">
        <p className="b-kicker">D20 Adventures</p>
        <h1>D20 Bench</h1>
        <p className="b-lede">How well each AI runs D20 Adventures as its game master, scored by the game’s own tests.</p>
        <p className="b-meta">
          Suite {results.suite} · {released} · commit <code>{results.release.gitSha.slice(0, 8)}</code>
        </p>
      </header>

      <div className="b-table-wrap">
        <table className="b-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Model</th>
              <th scope="col">Score</th>
              <th scope="col">Adventures</th>
              <th scope="col">Rulings</th>
              <th scope="col">Format</th>
              <th scope="col">Tokens / Scene</th>
              <th scope="col">Cost / Scene</th>
              <th scope="col">Speed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <ModelRow key={row.id} row={row} rank={i + 1} />
            ))}
          </tbody>
        </table>
      </div>

      <section className="b-notes">
        <h2>How It’s Scored</h2>
        <ul>
          <li>
            <strong>Adventures:</strong> {benchV1.plans.length} scripted playthroughs of the game’s real adventures. Each must reach its ending.
          </li>
          <li>
            <strong>Rulings:</strong> {probeIds(benchV1).length} player actions the GM must rule on: attacks, spells, checks and when no roll is needed.
          </li>
          <li>Each one runs {benchV1.runs} times. It counts only when every run is right. Flaky means right on some runs.</li>
          <li>Score weighs adventures and rulings half each.</li>
          <li>
            <strong>Format:</strong> answers that matched the game’s format on the first try.
          </li>
          <li>
            <strong>Cost:</strong> tokens used times each model’s public price. Speed is the median call on one machine.
          </li>
          <li>Every model runs at medium effort, on the same commit.</li>
        </ul>
      </section>

      <footer className="b-foot">
        <a href="https://d20adventures.com">d20adventures.com</a>
        <a href="https://github.com/johnpolacek/d20adventures.com">The tests are public</a>
      </footer>
    </main>
  )
}
