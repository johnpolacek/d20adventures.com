import { repoFile } from "@/lib/results"
import { benchEffort, benchModels, benchV2, DEAD_CONTINUES_PER_ENCOUNTER, MAX_DEAD_CONTINUES, probeIds } from "@d20/bench"
import { BookMark, DieMark, ScalesMark, ShieldMark, SwordsMark, WandMark } from "@d20/ui/ledger/marks"
import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { archivedReleases } from "@/lib/archive"
import { cases, detailsOf, suite } from "@/lib/details"
import { href, REPO, repoCommit } from "@/lib/models"
import { results } from "@/lib/results"
import { SuiteRules } from "../runs"
import { Divider } from "../ornaments"
import { ModelName, Plaque, Sheet } from "../sheet"

const day = (at: string) => new Date(at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })

export const metadata: Metadata = {
  title: "Versions",
  description: "Frozen D20 Bench suite releases, model stamps, pass rules, and plans for future versions.",
}

function Card({ title, icon, note, children }: { title: ReactNode; icon?: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="b-board b-card">
      <header>
        <h3>
          {icon && (
            <span className="b-chart-icon" aria-hidden>
              {icon}
            </span>
          )}
          {title}
        </h3>
        {note && <p>{note}</p>}
      </header>
      {children}
    </section>
  )
}

/**
 * Suite release history and roadmap: every frozen D20 Bench version with its exact stamps and rules, followed by what
 * is planned for future versions. Scores never cross suite versions.
 */
export default function Versions() {
  const probeCount = probeIds(suite).length
  const planCount = suite.plans.length
  const totalCases = planCount + probeCount
  const adventures = [...new Set(cases.plans.flatMap((p) => p.adventures.map((a) => a.title)))]
  const probeCategories = suite.categories.filter((c) => !c.plans)

  const figures: [string, ReactNode, string, ReactNode][] = [
    ["Current Suite", results.suite, `frozen ${day(results.release.at)}`, <DieMark key="i" />],
    ["Test Cases", String(totalCases), `${planCount} playthroughs · ${probeCount} probes`, <ScalesMark key="i" />],
    ["Models Run", `${results.models.length} of ${benchModels.length}`, `${suite.runs} runs per case`, <BookMark key="i" />],
    ["Game Version", results.release.gameVersion ? <code>{results.release.gameVersion}</code> : "pending", `commit ${results.release.gitSha.slice(0, 8)}`, <ShieldMark key="i" />],
  ]

  return (
    <Sheet
      kicker="Suite History & Roadmap"
      title="Versions"
      dek="Every D20 Bench version freezes its tests, pass rules, and game engine so every model runs the exact same game. Scores are never compared across versions."
    >
      <dl className="b-tiles">
        {figures.map(([label, value, note, icon]) => (
          <div key={label}>
            <span className="b-chart-icon" aria-hidden>
              {icon}
            </span>
            <dt>{label}</dt>
            <dd>
              <b>{value}</b>
              <span>{note}</span>
            </dd>
          </div>
        ))}
      </dl>

      <Plaque
        id={results.suite}
        title={
          <Link className="b-link" href={href.version(results.suite)}>
            {results.suite}
          </Link>
        }
        aside={<span className="b-tag">Current · Frozen</span>}
      >
        <dl className="b-stamps">
          <div>
            <dt>Suite</dt>
            <dd>{results.suite}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{results.sample ? "sample placeholder" : `${results.models.length} of ${benchModels.length} models run`}</dd>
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
            <dt>Reasoning Effort</dt>
            <dd>{benchEffort} (default)</dd>
          </div>
          <div>
            <dt>Frozen</dt>
            <dd>{day(results.release.at)}</dd>
          </div>
        </dl>

        <h3>What’s in {results.suite}</h3>
        <div className="b-columns">
          <p>
            <code>{results.suite}</code> {results.suite === "bench-v1" ? "is the first public D20 Bench release" : "is a frozen D20 Bench release"}: strictly code-checked, with no LLM judge. It pairs{" "}
            <Link className="b-link" href={href.playthroughs}>
              {planCount} scripted playthroughs
            </Link>{" "}
            across {adventures.length} real adventures ({adventures.join(", ")}) with{" "}
            <Link className="b-link" href={href.tests}>
              {probeCount} ruling probes
            </Link>{" "}
            across {probeCategories.map((c) => c.name).join(", ")}.
          </p>
          <p>
            Every model runs each case {suite.runs} times ({totalCases * suite.runs} total runs per model) on the same frozen{" "}
            <code>@d20/gm-core</code> engine and adventure content. Headline{" "}
            <Link className="b-link" href="/">
              GM Intelligence
            </Link>{" "}
            weighs playthroughs and probes half each by per-run pass rate, while the{" "}
            <Link className="b-link" href={href.matrix}>
              matrix
            </Link>{" "}
            keeps every individual run visible.
          </p>
        </div>

        <div className="b-release-lists">
          <div>
            <h3>Playthrough Pass Rules</h3>
            <ul>
              <li>Reaches the required checkpoint or ending with 0 errors and 0 repeated NPC lines</li>
              <li>0 dead-NPC resurrections across chapters</li>
              <li>
                At most {DEAD_CONTINUES_PER_ENCOUNTER} stalled turns per encounter (minimum {MAX_DEAD_CONTINUES})
              </li>
              <li>All required encounters and world facts verified</li>
              <SuiteRules />
            </ul>
            <p className="b-fine">
              Discarded hero dialogue is counted separately.
              {suite.gates?.maxStageDrops === undefined && " Dropped stage directions also count only as telemetry."}
            </p>
          </div>
          <div>
            <h3>Source Files on Github</h3>
            <ul className="b-method-links">
              <li>
                <a className="b-link" href={repoFile("packages/bench/src/suite.ts")} target="_blank" rel="noopener noreferrer">
                  <code>packages/bench/src/suite.ts</code>
                </a>{" "}
                the frozen suite list
              </li>
              <li>
                <a className="b-link" href={repoFile("apps/desktop/scripts/check-probes.json")} target="_blank" rel="noopener noreferrer">
                  <code>apps/desktop/scripts/check-probes.json</code>
                </a>{" "}
                the ruling probes
              </li>
              <li>
                <a className="b-link" href={repoFile("apps/desktop/scripts/playtest-plans.json")} target="_blank" rel="noopener noreferrer">
                  <code>apps/desktop/scripts/playtest-plans.json</code>
                </a>{" "}
                the scripted playthroughs
              </li>
              <li>
                <a className="b-link" href={repoFile("apps/desktop/scripts/eval-reliability.ts")} target="_blank" rel="noopener noreferrer">
                  <code>apps/desktop/scripts/eval-reliability.ts</code>
                </a>{" "}
                the playthrough pass rule
              </li>
              <li>
                <a className="b-link" href={repoFile("apps/desktop/scripts/game-version.ts")} target="_blank" rel="noopener noreferrer">
                  <code>apps/desktop/scripts/game-version.ts</code>
                </a>{" "}
                the game fingerprint hash
              </li>
              <li>
                <a className="b-link" href={`${REPO}/tree/${results.release.gitSha}/packages/gm-core`} target="_blank" rel="noopener noreferrer">
                  <code>packages/gm-core</code>
                </a>{" "}
                the 5E rules engine and GM core
              </li>
            </ul>
          </div>
        </div>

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
                    {s.cliVersion ? `, ${s.cliVersion}` : ""}, {day(s.at)}
                    {detailsOf(row.id) ? `, ${row.calls.toLocaleString("en-US")} calls` : ""})
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Plaque>

      {archivedReleases.length > 0 && (
        <>
          <Divider />
          <h2 className="b-section">Archived Releases</h2>
          <p className="b-section-dek">
            Frozen past suites kept permanently browsable with their own leaderboards, pass rules, and model stamps.
          </p>
          <div className="b-cards">
            {archivedReleases.map((rel) => (
              <Card
                key={rel.id}
                title={
                  <Link className="b-link" href={href.version(rel.id)}>
                    {rel.id}
                  </Link>
                }
                icon={<BookMark />}
                note={`frozen ${day(rel.results.release.at)} · ${rel.results.models.length} models`}
              >
                <p className="b-card-note">
                  {rel.suite.plans.length} playthroughs and {probeIds(rel.suite).length} probes ({rel.suite.runs} runs each) at game{" "}
                  <code>{rel.results.release.gameVersion ?? rel.results.release.gitSha.slice(0, 8)}</code>.
                </p>
                <ul className="b-card-links">
                  <li>
                    <Link className="b-link" href={href.version(rel.id)}>
                      View archived {rel.id} leaderboard
                    </Link>
                  </li>
                </ul>
              </Card>
            ))}
          </div>
        </>
      )}

      <Divider />
      {results.suite !== benchV2.id && (
        <>
          <h2 className="b-section">Planned for Future Versions</h2>
          <p className="b-section-dek">
            <code>bench-v2</code> ({benchV2.plans.length} playthroughs and {probeIds(benchV2).length} probes) is in development. Calibration comes before the suite freezes.
          </p>
          <div className="b-cards">
            <Card title="Tighter Code Gates" icon={<ShieldMark />} note="bench-v2 · promoting v1 telemetry">
              <p className="b-card-note">
                <code>{results.suite}</code> records <code>stageDrops</code> (invalid places, speakers, or stage directions) as telemetry without failing
                runs. In <code>bench-v2</code>, <code>stageDrops === 0</code> and zero ruling faults are required.
              </p>
              <ul className="b-card-links is-rule">
                <li>Zero invalid stage directions or unknown-speaker beats (stageDrops)</li>
                <li>Dedicated SRD 5.2.1 bench test heroes (no reskinned L1 premades)</li>
                <li>Explicit off-floor engine ruling capture beside Raw Model JSON</li>
              </ul>
            </Card>

            <Card title="Broader GM Duties" icon={<SwordsMark />} note={`bench-v2 · ${probeIds(benchV2).length} probes`}>
              <p className="b-card-note">
                The new suite covers more adventures and checks how a ruling changes when one fact changes.
              </p>
              <ul className="b-card-links is-rule">
                <li>NPC &amp; monster turn rulings (Forest Drake breath, Owlbear Search, Cunning Action)</li>
                <li>Encounter exit-check probes testing exit-check-service.ts directly</li>
                <li>When to end a scene that has run its course, and when to let it run</li>
                <li>Paired refusals and legal actions, companion memory and private instructions</li>
              </ul>
            </Card>

            <Card title="Story Quality Judge" icon={<WandMark />} note="bench-v2+ · calibrated LLM judge">
              <p className="b-card-note">
                Code can verify rulings and world state, but not whether narration stays faithful, avoids sycophancy, or keeps secrets. A 7-question scene
                judge is already in the repo and will join a future version only after clearing every fairness bar.
              </p>
              <ul className="b-card-links is-rule">
                <li>7 questions: exits, notes, continuity, stalling, sycophancy, PC agency, leaks</li>
                <li>≥80% catches and passes per question, human-checked across model families</li>
                <li>Verified agreement from a second model family before publishing</li>
              </ul>
            </Card>
          </div>

          <Divider />
        </>
      )}
      <Plaque title="How Versioning Works">
        <div className="b-columns">
          <p>
            <strong>Frozen game, fair comparisons.</strong>{" "}
            <a className="b-link" href={repoFile("apps/desktop/scripts/game-version.ts")} target="_blank" rel="noopener noreferrer">
              <code>game-version.ts</code>
            </a>{" "}
            hashes the engine, prompts, adventures, and eval definitions into a 12-character fingerprint. Site edits or update posts leave that hash
            untouched; any change to the game, a probe, a plan, or a pass rule changes the version and starts a new release.
          </p>
          <p>
            <strong>No mixing scores across suites.</strong> Each release starts with a fresh leaderboard. Every past version
            stays archived on this page with its stamps and source links intact. For full details on how tests are sourced and graded, see{" "}
            <Link className="b-link" href={href.method}>
              How It Works
            </Link>
            .
          </p>
        </div>
      </Plaque>
    </Sheet>
  )
}
