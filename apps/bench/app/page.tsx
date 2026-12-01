import { benchV1, probeIds } from "@d20/bench"
import { LedgerShell } from "@d20/ui/ledger/ledger-page"
import { results, rows, type Row } from "@/lib/results"

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
const percent = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "–")
const thousands = (n: number | null) => (n == null ? "–" : `${(n / 1000).toFixed(1)}k`)
const dollars = (n: number | null) => (n == null ? "–" : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(3)}`)
const tierLabel = { top: "Top", mid: "Mid", low: "Low Price" } as const

function Tally({ right, flaky, total }: { right: number; flaky: number; total: number }) {
  return (
    <>
      {right}/{total}
      {flaky > 0 && <span className="b-sub">{flaky} flaky</span>}
    </>
  )
}

function ModelRow({ row, rank }: { row: Row; rank: number }) {
  return (
    <tr>
      <td className="up-cell-num">{rank}</td>
      <th scope="row">
        <span className="b-name">{row.model.name}</span>
        <span className="b-maker">
          {row.model.maker} · <span className={`b-tier-${row.model.tier}`}>{tierLabel[row.model.tier]}</span>
        </span>
      </th>
      <td align="right" className="b-score">
        {row.score.toFixed(1)}
      </td>
      <td align="right">
        <Tally right={row.plans.everyTime} flaky={row.plans.flaky} total={row.plans.total} />
      </td>
      <td align="right">
        <Tally right={row.probes.everyTime} flaky={row.probes.flaky} total={row.probes.total} />
      </td>
      <td align="right">{percent(row.schema.firstTry, row.schema.total)}</td>
      <td align="right">{thousands(row.tokensPerScene)}</td>
      <td align="right" className="up-cell-money">
        {dollars(row.costPerScene)}
      </td>
      <td align="right">
        {seconds(row.medianMs)}
        <span className="b-sub">p95 {seconds(row.p95Ms)}</span>
      </td>
    </tr>
  )
}

export default function Home() {
  const released = new Date(results.release.at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  return (
    <LedgerShell>
      <div className="up-layout">
        <article className="up-main b-wide">
          <header className="up-title-block">
            {results.sample && (
              <p className="b-banner" role="note">
                <strong>Sample Data.</strong> These scores are made up to build the page. No model has run the bench yet.
              </p>
            )}
            <h1>D20 Bench</h1>
            <p className="up-dek">How well each AI runs D20 Adventures as its game master, scored by the game’s own tests.</p>
            <p className="up-meta">
              <span>Suite {results.suite}</span>
              <span>{released}</span>
              <span>Commit {results.release.gitSha.slice(0, 8)}</span>
            </p>
          </header>

          <div className="up-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Model</th>
                  <th scope="col" align="right">Score</th>
                  <th scope="col" align="right">Adventures</th>
                  <th scope="col" align="right">Rulings</th>
                  <th scope="col" align="right">Format</th>
                  <th scope="col" align="right">Tokens / Scene</th>
                  <th scope="col" align="right">Cost / Scene</th>
                  <th scope="col" align="right">Speed</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <ModelRow key={row.id} row={row} rank={i + 1} />
                ))}
              </tbody>
            </table>
          </div>

          <section className="up-prose">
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
        </article>
      </div>
    </LedgerShell>
  )
}
