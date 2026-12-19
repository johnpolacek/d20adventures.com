import { benchModels, type ProbeCase } from "@d20/bench"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import type { ReactNode } from "react"
import { sentence, testTitle } from "@/lib/copy"
import { href } from "@/lib/models"
import { cases, detailsOf, named, probeCase, sent, sentTo, statusOf, suite } from "@/lib/details"
import { DieMark, ShieldMark, SwordsMark, WandMark } from "@d20/ui/ledger/marks"
import { Divider } from "../../ornaments"
import { ModelName, Pips, Plaque, Sheet, testArt, Verdict } from "../../sheet"
import { foldRuns, RunAnswer } from "./answer"
import { GraderAssertions, Sent } from "./sent"

type Props = { params: Promise<{ test: string }> }

export const dynamicParams = false
export const generateStaticParams = () => cases.probes.map((p) => ({ test: p.id }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { test } = await params
  const c = probeCase(test)
  return c ? { title: testTitle(c.id), description: `A D20 Bench ruling test: ${c.action}` } : {}
}

/** Run numbers in words: "1 and 3", "1, 2 and 3". */
const listed = (n: number[]) => (n.length < 2 ? String(n[0]) : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`)

type Ruled = ProbeCase["ruling"]
const marks: Record<Ruled["kind"], ReactNode> = { none: <DieMark />, attack: <SwordsMark />, spell: <WandMark />, feature: <ShieldMark />, check: <DieMark /> }
const modes: Record<NonNullable<Ruled["mode"]>, string> = { advantage: "Advantage", disadvantage: "Disadvantage", normal: "Neither Advantage nor Disadvantage" }

/**
 * The right ruling as the roll a player would be shown: what it is ruled as, set large under its mark, then the target
 * numbers on dice and how the d20 is rolled, and under a hairline whatever else the ruling must hold.
 */
function Ruling({ ruling }: { ruling: Ruled }) {
  const last = ruling.as.length - 1
  return (
    <>
      <div className={`b-roll is-${ruling.kind}`}>
        <span className="b-roll-mark" aria-hidden>
          {marks[ruling.kind]}
        </span>
        {/* Any one of these is right: "Athletics or Acrobatics", "No Roll, Disengage or Dodge". */}
        <p className="b-roll-name">
          {ruling.as.map((name, i) => (
            <span key={name}>
              {i > 0 && i === last && <em>or</em>}
              {name}
              {i < last - 1 && ","}
            </span>
          ))}
        </p>
        {(ruling.dcs || ruling.mode) && (
          <p className="b-roll-facts">
            {ruling.dcs && (
              <span className="b-dcs" role="img" aria-label={`Target number ${ruling.dcs.join(" or ")}`}>
                {ruling.dcs.map((n) => (
                  <span key={n}>
                    <svg viewBox="0 0 40 44" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" aria-hidden>
                      <path d="M20 1 39 11.75v20.5L20 43 1 32.25v-20.5Z" />
                    </svg>
                    {n}
                  </span>
                ))}
              </span>
            )}
            {ruling.mode && <span className="b-tag">{modes[ruling.mode]}</span>}
          </p>
        )}
      </div>
      {ruling.also.length > 0 && (
        <dl className="b-roll-rest">
          {ruling.also.map((part) => (
            <div key={part.label + part.value}>
              <dt>{part.label}</dt>
              <dd>{part.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

/** One ruling test: the scene the GM is given, the player's action, the ruling that is right, then every model's runs. */
export default async function Test({ params }: Props) {
  const { test } = await params
  const c = probeCase(test)
  if (!c) notFound()
  const category = suite.categories.find((k) => k.groups?.includes(c.group))
  const call = sentTo(c.id)
  const steps = Array.isArray(c.check.steps) ? c.check.steps.length : 0
  const decision = "expectExit" in c.check || c.check.checks?.toString() === "npc-turn"
  const waiting = benchModels.filter((m) => !detailsOf(m.id))
  // The tests before and after this one, in the suite's order.
  const at = cases.probes.findIndex((p) => p.id === c.id)
  const step = (i: number) => {
    const p = cases.probes[i]
    return p && { href: href.test(p.id), title: testTitle(p.id) }
  }
  return (
    <Sheet
      art={testArt(c.id)}
      prev={step(at - 1)}
      next={step(at + 1)}
      kicker={category?.name === c.group ? c.group : `${category?.name ?? "Ruling"} · ${c.group}`}
      title={testTitle(c.id)}
      dek={`${c.adventure.title}, ${c.encounter.title}. ${c.actor ?? c.hero} acts. ${steps ? (c.paired ? `Both of the ${steps} independent decisions must pass.` : `All ${steps} steps must pass in order.`) : "Code checks the GM’s decision."}`}
    >
      <div className="b-case">
        <Plaque title="The Scene">
          {c.scene.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {c.narrative && <p className="b-now">{c.narrative}</p>}
          {c.setup.length > 0 && (
            <>
              <h3>Set for This Test</h3>
              <ul>
                {c.setup.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
          {c.notes && (
            <details className="b-notes">
              <summary>The Encounter’s Notes for the GM</summary>
              {c.notes.split(/\n+/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </details>
          )}
        </Plaque>
        <div className="b-case-side">
          <Plaque title={decision ? "The Decision" : steps ? (c.paired ? "The Paired Decisions" : "The Sequence") : "The Player’s Action"}>
            <blockquote className="b-action">{c.action}</blockquote>
            <p className="b-by">{c.actor ?? c.hero}</p>
          </Plaque>
          <Plaque title="The Right Ruling">
            <Ruling ruling={c.ruling} />
            {!decision && <p className="b-fine b-roll-foot">An unexpected Bonus Action also fails the run. Standard check DCs use the game’s ladder of 5, 10, 15, 20, 25 and 30.</p>}
          </Plaque>
        </div>
      </div>

      {call && (
        <>
          <Divider />
          <Sent firstStep={steps > 0} decision={decision} call={call} system={sent.system} gitSha={sent.gitSha} />
        </>
      )}

      <Divider />
      <h2 className="b-section">How Each Model Ruled</h2>
      <GraderAssertions check={c.check} />
      <div className="b-models">
        {benchModels.map((m) => {
          const runs = detailsOf(m.id)?.probes[c.id]
          if (!runs) return null
          return (
            <Plaque key={m.id} id={m.id} title={<ModelName id={m.id} name={m.name} />} aside={<><Pips runs={runs} /> <Verdict status={statusOf(runs)} /></>}>
              <ol className="b-runs">
                {foldRuns(runs).map((f) => {
                  const r = f.run
                  return (
                    <li key={f.runs.join()} className={r.pass ? "is-pass" : "is-fail"}>
                      <span className="b-run-n">{f.runs.length > 1 ? `Runs ${listed(f.runs)}` : `Run ${f.runs[0]}`}</span>
                      <span className="b-run-mark">{r.pass ? "Right" : "Wrong"}</span>
                      <div className="b-run-body">
                        {r.ruling === null ? (
                          <p className="b-unkept">Ruling not kept. This run was made before the bench kept each run’s own ruling.</p>
                        ) : (
                          <p className="b-ruling">{sentence(named(r.ruling))}</p>
                        )}
                        {!r.answer && r.faults.length > 0 && (
                          <ul className="b-faults">
                            {r.faults.map((fault) => (
                              <li key={fault}>{sentence(named(fault))}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <span className="b-run-time">{f.ms.map((ms) => `${(ms / 1000).toFixed(1)}s`).join(" · ")}</span>
                      {(r.answer || r.replies?.length) && (
                        <div className="b-run-more">
                          <RunAnswer check={c.check} answer={r.answer} faults={r.faults} pass={r.pass} replies={r.replies} attempts={r.attempts} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>
            </Plaque>
          )
        })}
      </div>
      {waiting.length > 0 && <p className="b-fine b-waiting">Not run yet: {waiting.map((m) => m.name).join(", ")}.</p>}
    </Sheet>
  )
}
