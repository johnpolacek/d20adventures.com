import { benchEffort, benchModels, categoryScore, DEAD_CONTINUES_PER_ENCOUNTER, MAX_DEAD_CONTINUES, probeIds } from "@d20/bench"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { allReleases, releaseOf } from "@/lib/archive"
import { href, repoCommit } from "@/lib/models"
import { Divider } from "../../ornaments"
import { ModelName, Plaque, Sheet } from "../../sheet"

type Props = { params: Promise<{ version: string }> }

export const dynamicParams = false
export const generateStaticParams = () => allReleases.map((r) => ({ version: r.id }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { version } = await params
  const rel = releaseOf(version)
  return rel
    ? {
        title: `${rel.id} Results`,
        description: `Frozen D20 Bench ${rel.id} leaderboard (${rel.results.models.length} models, ${rel.suite.plans.length} playthroughs, ${probeIds(rel.suite).length} probes).`,
      }
    : {}
}

const day = (at: string) => new Date(at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
const pct = (n: number | null) => (n == null ? "—" : `${n.toFixed(1)}%`)
const money = (n: number | null) => (n == null ? "—" : n < 1 ? `${n.toFixed(2)}¢` : n < 10 ? `${n.toFixed(1)}¢` : `${Math.round(n)}¢`)
const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`

/**
 * Permanent snapshot page for any frozen D20 Bench release (current or archived). Keeps every past suite's leaderboard,
 * category scores, pass rules, and model stamps permanently browsable without mixing scores across suite versions.
 */
export default async function VersionSnapshotPage({ params }: Props) {
  const { version } = await params
  const rel = releaseOf(version)
  if (!rel) notFound()

  const { results, suite, rows } = rel
  const probeCount = probeIds(suite).length
  const planCount = suite.plans.length
  const at = allReleases.findIndex((r) => r.id === rel.id)
  const step = (i: number) => {
    const target = allReleases[i]
    return target && { href: href.version(target.id), title: target.id }
  }

  return (
    <Sheet
      prev={step(at - 1)}
      next={step(at + 1)}
      kicker={rel.current ? "Current Frozen Release" : "Archived Release"}
      title={rel.id}
      dek={`${planCount} playthroughs and ${probeCount} probes (${suite.runs} runs each) frozen at game ${results.release.gameVersion ?? results.release.gitSha.slice(0, 8)} on ${day(results.release.at)}. Scores never cross suite versions.`}
    >
      <Plaque
        title="Release Summary"
        aside={<span className="b-tag">{rel.current ? "Current · Frozen" : "Archived · Frozen"}</span>}
      >
        <dl className="b-stamps">
          <div>
            <dt>Suite</dt>
            <dd>{rel.id}</dd>
          </div>
          <div>
            <dt>Models Run</dt>
            <dd>{results.sample ? "sample placeholder" : `${results.models.length} of ${benchModels.length}`}</dd>
          </div>
          <div>
            <dt>Game Version</dt>
            <dd>{results.release.gameVersion ?? "pending"}</dd>
          </div>
          <div>
            <dt>Commit</dt>
            <dd>
              <a className="b-link" href={repoCommit(results.release.gitSha)} target="_blank" rel="noopener noreferrer">
                {results.release.gitSha.slice(0, 8)}
              </a>
            </dd>
          </div>
          <div>
            <dt>Frozen</dt>
            <dd>{day(results.release.at)}</dd>
          </div>
          <div>
            <dt>Stage Hygiene Gate</dt>
            <dd>{suite.gates?.maxStageDrops !== undefined ? `≤ ${suite.gates.maxStageDrops} dropped beats` : "telemetry only"}</dd>
          </div>
          {suite.gates?.maxRulingFaults !== undefined && (
            <div>
              <dt>Ruling Faults Gate</dt>
              <dd>≤ {suite.gates.maxRulingFaults} engine-verifiable faults</dd>
            </div>
          )}
        </dl>
        {rel.evidence && <details>
          <summary>Download archived cases, prompts and run evidence</summary>
          <ul>{rel.evidence.map(file => <li key={file}><a className="b-link" download href={`/evidence/${rel.id}/${file}`}>{file}</a></li>)}</ul>
        </details>}
        {rel.current ? (
          <p className="b-fine">
            This is the active suite on the{" "}
            <Link className="b-link" href="/">
              live leaderboard
            </Link>{" "}
            with interactive charts, test-by-test matrices, and full transcripts.
          </p>
        ) : (
          <p className="b-fine">
            Archived snapshot preserved verbatim from <code>{rel.id}</code>. Return to{" "}
            <Link className="b-link" href="/">
              the current leaderboard
            </Link>{" "}
            or browse all suites on{" "}
            <Link className="b-link" href={href.versions}>
              Versions
            </Link>
            .
          </p>
        )}
      </Plaque>

      <Divider />
      <h2 className="b-section">Frozen Leaderboard</h2>
      <p className="b-section-dek">
        Per-run pass rates across {suite.plans.length} playthroughs and {probeCount} probes ({(suite.plans.length + probeCount) * suite.runs} runs per
        model).
      </p>
      <div className="b-board b-table-wrap">
        <table className="b-table">
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">GM Score</th>
              {suite.categories.map((c) => (
                <th key={c.name} scope="col">
                  {c.name}
                </th>
              ))}
              <th scope="col">Schema 1st Try</th>
              <th scope="col">Cost / Task</th>
              <th scope="col">Median Time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const schemaPct = row.schema.total ? (row.schema.firstTry / row.schema.total) * 100 : null
              return (
                <tr key={row.id}>
                  <th scope="row">
                    {rel.current ? (
                      <Link className="b-link" href={href.model(row.id)}>
                        <ModelName id={row.id} name={row.model.name} />
                      </Link>
                    ) : (
                      <ModelName id={row.id} name={row.model.name} />
                    )}
                  </th>
                  <td>
                    <strong>{pct(row.score)}</strong>
                  </td>
                  {suite.categories.map((c) => (
                    <td key={c.name}>{pct(categoryScore(row, c))}</td>
                  ))}
                  <td>{pct(schemaPct)}</td>
                  <td>{money(row.costPerTask)}</td>
                  <td>{sec(row.taskMedianMs)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <Divider />
      <Plaque title="Pass Rules & Model Stamps">
        <ul>
          <li>
            Playthroughs must reach the required checkpoint or ending with 0 errors, 0 repeated NPC lines, 0 dead-NPC resurrections, and at most{" "}
            {DEAD_CONTINUES_PER_ENCOUNTER} stalled turns per encounter (minimum {MAX_DEAD_CONTINUES}).
          </li>
          {suite.gates?.maxStageDrops !== undefined && (
            <li>
              Stage hygiene gate: at most {suite.gates.maxStageDrops} invalid stage directions or unknown-speaker beats (<code>stageDrops</code>) per
              run.
            </li>
          )}
          {suite.gates?.maxRulingFaults !== undefined && <li>At most {suite.gates.maxRulingFaults} ruling faults per run.</li>}
          <li>All required encounters and world facts verified.</li>
        </ul>
        {!results.sample && results.models.length > 0 && (
          <>
            <h3>Model Stamps</h3>
            <ul className="b-method-links">
              {results.models.map((row) => {
                const m = benchModels.find((b) => b.id === row.id)!
                const s = row.stamps[0]
                return (
                  <li key={row.id}>
                    <ModelName id={m.id} name={m.name} /> ({s.provider}, {s.resolvedModel ?? s.askedModel ?? m.model}
                    {s.effort && s.effort !== benchEffort ? `, ${s.effort} effort` : ""}
                    {s.cliVersion ? `, ${s.cliVersion}` : ""}, {day(s.at)}, {row.calls.toLocaleString("en-US")} calls)
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Plaque>
    </Sheet>
  )
}
