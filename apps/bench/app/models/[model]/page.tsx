import { benchModels, categoryScore, costPerTask, score, tokensPerTask } from "@d20/bench"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { planCopy, planTitle, sentence, testTitle } from "@/lib/copy"
import { detailsOf, named, statusOf, suite } from "@/lib/details"
import { href, modelOf } from "@/lib/models"
import { results } from "@/lib/results"
import { failures } from "../../runs"
import { headerArt, ModelName, Pips, Plaque, Sheet, Verdict } from "../../sheet"

type Props = { params: Promise<{ model: string }> }

export const dynamicParams = false
export const generateStaticParams = () => benchModels.map((m) => ({ model: m.id }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { model } = await params
  const m = modelOf(model)
  return m ? { title: m.name, description: `How ${m.name} runs D20 Adventures as game master: every test, every run.` } : {}
}

const tiers = { top: "top model", mid: "middle model", low: "low-price model" }
const day = (at: string) => new Date(at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })

/** One model: its scores, what ran, then every test with its runs, each linked to its proof. */
export default async function Model({ params }: Props) {
  const { model } = await params
  const m = modelOf(model)
  if (!m) notFound()
  const row = results.models.find((r) => r.id === m.id)
  const d = detailsOf(m.id)
  const kicker = `${m.maker} · Its ${tiers[m.tier]}`
  if (!row || !d)
    return (
      <Sheet art={headerArt.models} kicker={kicker} title={<ModelName id={m.id} name={m.name} link={false} />} dek={`Not run yet. D20 Bench has not played ${m.name} on ${results.suite}.`}>
        <p className="b-fine b-waiting">
          Its runs will appear here once it has played. See <Link href={href.tests}>every test</Link> it will meet.
        </p>
      </Sheet>
    )
  const cost = costPerTask(row)
  const tokens = tokensPerTask(row)
  const stamp = row.stamps[0]
  const figures: [string, string, string][] = [
    ["GM Intelligence", String(score(row)), "of 100 (per-run pass rate)"],
    [
      "Playthroughs",
      row.plans.totalRuns !== undefined ? `${row.plans.passedRuns} of ${row.plans.totalRuns}` : `${row.plans.everyTime} of ${row.plans.total}`,
      `${row.plans.everyTime} every run, ${row.plans.flaky} on some, ${row.plans.alwaysWrong} never`,
    ],
    [
      "Ruling accuracy",
      row.probes.totalRuns !== undefined ? `${row.probes.passedRuns} of ${row.probes.totalRuns}` : `${row.probes.everyTime} of ${row.probes.total}`,
      `${row.probes.everyTime} every run, ${row.probes.flaky} on some, ${row.probes.alwaysWrong} never`,
    ],
    ["Time per Task", `${(row.taskMedianMs / 1000).toFixed(1)}s`, `median, ${(row.taskP95Ms / 1000).toFixed(1)}s at the 95th percentile`],
    ["Cost per Task", cost == null ? "–" : `${(cost * 100).toFixed(1)}¢`, tokens == null ? "tokens not reported" : `${tokens.toLocaleString("en-US")} tokens a task`],
    [
      "Valid on the First Try",
      `${row.schema.firstTry} of ${row.schema.total}`,
      row.schema.recovered === undefined ? "structured answers" :
        `${row.schema.total + row.schema.recovered + row.schema.exhausted!} attempts, ${row.schema.recovered} fixed on retry, ${row.schema.exhausted} failed twice`,
    ],
  ]
  return (
    <Sheet
      art={headerArt.models}
      kicker={kicker}
      title={<ModelName id={m.id} name={m.name} link={false} />}
      dek={`Every test ${m.name} met as game master, with each of its ${suite.runs} runs. Open a test for what it ruled, or a run for its transcript.`}
    >
      <dl className="b-figures">
        {figures.map(([label, value, note]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <b>{value}</b>
              <span>{note}</span>
            </dd>
          </div>
        ))}
      </dl>

      {suite.categories.map((category) => (
        <Plaque key={category.name} title={category.name} aside={<span className="b-cat-score">{Math.round(categoryScore(row, category))}</span>}>
          {category.plans ? (
            <table className="b-list">
              <tbody>
                {suite.plans.map((id) => {
                  const runs = d.plans[id]
                  return (
                    <tr key={id}>
                      <th scope="row">
                        <Link href={href.plan(id, m.id)} prefetch={false}>{planTitle(id)}</Link>
                        <span>{planCopy[id]?.note}</span>
                      </th>
                      <td>
                        <Verdict status={statusOf(runs)} />
                      </td>
                      <td className="b-list-runs">
                        {runs.map((r, i) => (
                          <Link key={i} href={href.run(id, m.id, i + 1)} prefetch={false} className={r.pass ? "is-pass" : "is-fail"} title={r.pass ? "Passed" : `Failed on ${failures(r, id).join(" and ")}`}>
                            Run {i + 1}
                          </Link>
                        ))}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <table className="b-list">
              <tbody>
                {(category.groups ?? []).flatMap((group) =>
                  suite.probes[group].map((id) => {
                    const runs = d.probes[id]
                    const wrong = [...new Set(runs.filter((r) => !r.pass).flatMap((r) => r.faults))]
                    return (
                      <tr key={id}>
                        <th scope="row">
                          <Link href={href.test(id, m.id)} prefetch={false}>{testTitle(id)}</Link>
                          <span>{wrong.length ? wrong.map((f) => sentence(named(f))).join(". ") : group}</span>
                        </th>
                        <td>
                          <Verdict status={statusOf(runs)} />
                        </td>
                        <td className="b-list-pips">
                          <Link href={href.test(id, m.id)} prefetch={false}>
                            <Pips runs={runs} />
                          </Link>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          )}
        </Plaque>
      ))}

      <Plaque title="What Ran">
        <dl className="b-stamps">
          <div>
            <dt>Model</dt>
            <dd>{stamp.resolvedModel ?? stamp.askedModel ?? m.model}</dd>
          </div>
          <div>
            <dt>Effort</dt>
            <dd>{stamp.effort ?? "default"}</dd>
          </div>
          <div>
            <dt>Run Through</dt>
            <dd>{stamp.cliVersion ?? stamp.provider}</dd>
          </div>
          <div>
            <dt>Run On</dt>
            <dd>{[...new Set(row.stamps.map((s) => day(s.at)))].join(" and ")}</dd>
          </div>
          <div>
            <dt>Game Version</dt>
            <dd>{stamp.gameVersion ?? "unversioned"}</dd>
          </div>
          <div>
            <dt>Calls</dt>
            <dd>
              {row.calls.toLocaleString("en-US")} over {row.tasks.toLocaleString("en-US")} tasks
            </dd>
          </div>
        </dl>
      </Plaque>
    </Sheet>
  )
}
