import { benchModels } from "@d20/bench"
import type { Metadata } from "next"
import Link from "next/link"
import { href } from "@/lib/models"
import { results, rows } from "@/lib/results"
import { headerArt, ModelName, Sheet } from "../sheet"

export const metadata: Metadata = {
  title: "Models",
  description: "Every AI model evaluated on D20 Bench, with scores, speed, cost per task, and links to every ruling and playthrough transcript.",
}

const tiers = { top: "Top model", mid: "Middle model", low: "Low-price model" }
const cents = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)}¢`

/** Index of every model in the bench: scored models first in leaderboard order, then any models not yet run. */
export default function Models() {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const ordered = [...rows.map((r) => r.model), ...benchModels.filter((m) => !byId.has(m.id))]

  return (
    <Sheet
      art={headerArt.models}
      kicker={`Suite ${results.suite} · ${benchModels.length} Models`}
      title="Models"
      dek={`D20 Bench runs each model on the same frozen game version. Each scorecard shows the recorded reasoning effort. Open any model for its full scorecard, rulings, and playthrough transcripts.`}
    >
      <div className="b-cards">
        {ordered.map((m) => {
          const row = byId.get(m.id)
          const planSummary =
            row &&
            (row.plans.totalRuns !== undefined
              ? `${row.plans.passedRuns} of ${row.plans.totalRuns} playthrough runs`
              : `${row.plans.everyTime} of ${row.plans.total} playthroughs`)
          const probeSummary =
            row &&
            (row.probes.totalRuns !== undefined
              ? `${row.probes.passedRuns} of ${row.probes.totalRuns} ruling runs`
              : `${row.probes.everyTime} of ${row.probes.total} rulings`)
          return (
            <section key={m.id} className="b-board b-card">
              <header>
                <h3>
                  <ModelName id={m.id} name={m.name} />
                </h3>
                <p>
                  {m.maker} · {tiers[m.tier]}
                </p>
              </header>
              {row ? (
                <>
                  <p className="b-card-count">
                    <span className="b-seal is-gold">{Math.round(row.score)}</span> GM Intelligence (of 100)
                  </p>
                  <p className="b-card-note">
                    {row.stamps[0].effort ?? "default"} effort · {planSummary} · {probeSummary}
                    {row.taskMedianMs > 0 && ` · ${(row.taskMedianMs / 1000).toFixed(1)}s median`}
                    {row.costPerTask != null && ` · ${cents(row.costPerTask * 100)} / task`}
                  </p>
                </>
              ) : (
                <p className="b-card-note">Not run yet on {results.suite}.</p>
              )}
              <ul className="b-card-links">
                <li>
                  <Link className="b-link" href={href.model(m.id)}>
                    {row ? "See Scorecard & Runs" : "View Model Page"}
                  </Link>
                </li>
              </ul>
            </section>
          )
        })}
      </div>
    </Sheet>
  )
}
