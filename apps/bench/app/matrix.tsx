import { benchModels, categoryScore } from "@d20/bench"
import Link from "next/link"
import { planCopy, planTitle, testTitle } from "@/lib/copy"
import { detailsOf, statusOf, suite } from "@/lib/details"
import { categorySlugs, colors, href } from "@/lib/models"
import { results } from "@/lib/results"
import { Compare } from "./compare"
import { Pips } from "./sheet"

type Row = { id: string; title: string; note?: string; to: (model?: string) => string; runs: (model: string) => { pass: boolean }[] | undefined }

/**
 * The tests by models matrix: a row a test, a column a model, a cell that test's runs on that model. Each cell opens
 * the runs behind it, each test its own page and each model its own.
 */
export function Matrix({ filter = "all" }: { filter?: "all" | "plans" | "probes" } = {}) {
  const categories = suite.categories.filter((category) => (filter === "plans" ? !!category.plans : filter === "probes" ? !category.plans : true))
  const sections = categories.map((category) => ({
    category,
    groups: category.plans
      ? [
          {
            name: undefined as string | undefined,
            rows: suite.plans.map((id): Row => ({ id, title: planTitle(id), note: planCopy[id]?.note, to: (m) => href.plan(id, m), runs: (m) => detailsOf(m)?.plans[id] })),
          },
        ]
      : (category.groups ?? []).map((group) => ({
          name: group as string | undefined,
          rows: suite.probes[group].map((id): Row => ({ id, title: testTitle(id), to: (m) => href.test(id, m), runs: (m) => detailsOf(m)?.probes[id] })),
        })),
  }))
  const models = benchModels.filter(m => detailsOf(m.id)).map(({ id, name }) => ({ id, name }))
  const cols = benchModels.length + 1
  return (
    <>
      <p className="b-key">
        <span>
          <Pips runs={[{ pass: true }, { pass: true }, { pass: true }]} label="Three right runs" /> Right every run
        </span>
        <span>
          <Pips runs={[{ pass: true }, { pass: false }, { pass: true }]} label="One wrong run of three" /> Right on some
        </span>
        <span>
          <Pips runs={[{ pass: false }, { pass: false }, { pass: false }]} label="Three wrong runs" /> Wrong every run
        </span>
        <span>
          <i className="b-none" aria-hidden>
            ·
          </i>{" "}
          Not run yet
        </span>
      </p>
      <Compare models={models} runs={suite.runs} cases={sections.flatMap(s => s.groups.flatMap(g => g.rows.map(row => ({
        title: row.title, url: row.to(), counts: models.map(m => row.runs(m.id)?.filter(r => r.pass).length ?? 0),
      }))))} />
      <div className="b-scroll b-matrix-frame" role="region" tabIndex={0} aria-label="Test results by model">
        <table className="b-matrix">
          <thead>
            <tr>
              <th scope="col" className="b-matrix-test">
                Test
              </th>
              {benchModels.map((m) => (
                <th scope="col" key={m.id} className={detailsOf(m.id) ? undefined : "is-none"}>
                  <Link href={href.model(m.id)} prefetch={false}>
                    <span className="b-dot" style={{ background: colors[m.id] }} aria-hidden />
                    <span>{m.name}</span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          {sections.map(({ category, groups }) => (
            <tbody key={category.name} id={filter === "probes" ? categorySlugs[category.name] : undefined}>
              <tr className="b-matrix-cat">
                <th scope="colgroup" className="b-matrix-test">
                  {category.name}
                </th>
                {benchModels.map((m) => {
                  const row = results.models.find((r) => r.id === m.id)
                  return (
                    <td key={m.id} className={row ? undefined : "is-none"}>
                      {row ? Math.round(categoryScore(row, category)) : ""}
                    </td>
                  )
                })}
              </tr>
              {groups.map((group) => [
                group.name && groups.length > 1 && (
                  <tr className="b-matrix-group" key={group.name}>
                    <th scope="colgroup" colSpan={cols}>
                      {/* Its own box, so it stays at the left while the matrix scrolls sideways under it. */}
                      <span>{group.name}</span>
                    </th>
                  </tr>
                ),
                ...group.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="b-matrix-test">
                      <Link href={row.to()} prefetch={false}>{row.title}</Link>
                    </th>
                    {benchModels.map((m) => {
                      const runs = row.runs(m.id)
                      if (!runs)
                        return (
                          <td key={m.id} className="is-none" aria-label={`${m.name}: not run yet`}>
                            ·
                          </td>
                        )
                      const right = runs.filter((r) => r.pass).length
                      return (
                        <td key={m.id} className={`is-${statusOf(runs)}`}>
                          <Link href={row.to(m.id)} prefetch={false} title={`${m.name}: right on ${right} of ${runs.length} runs`}>
                            <Pips runs={runs} label={`${m.name}: right on ${right} of ${runs.length} runs`} />
                          </Link>
                        </td>
                      )
                    })}
                  </tr>
                )),
              ])}
            </tbody>
          ))}
        </table>
      </div>
    </>
  )
}
