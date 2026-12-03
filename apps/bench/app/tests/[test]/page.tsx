import { benchModels } from "@d20/bench"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { sentence, testTitle } from "@/lib/copy"
import { href } from "@/lib/models"
import { cases, detailsOf, named, probeCase, statusOf, suite } from "@/lib/details"
import { Divider } from "../../ornaments"
import { ModelName, Pips, Plaque, Sheet, testArt, Verdict } from "../../sheet"

type Props = { params: Promise<{ test: string }> }

export const dynamicParams = false
export const generateStaticParams = () => cases.probes.map((p) => ({ test: p.id }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { test } = await params
  const c = probeCase(test)
  return c ? { title: testTitle(c.id), description: `A D20 Bench ruling test: ${c.action}` } : {}
}

/** One ruling test: the scene the GM is given, the player's action, the ruling that is right, then every model's runs. */
export default async function Test({ params }: Props) {
  const { test } = await params
  const c = probeCase(test)
  if (!c) notFound()
  const category = suite.categories.find((k) => k.groups?.includes(c.group))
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
      dek={`${c.adventure.title}, ${c.encounter.title}. ${c.actor ?? c.hero} acts. The GM is asked once and its ruling is graded by code.`}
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
          <Plaque title="The Player’s Action">
            <blockquote className="b-action">{c.action}</blockquote>
          </Plaque>
          <Plaque title="The Right Ruling">
            <ul>
              {c.expected.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="b-fine">A Bonus Action the test does not name, or a target number off the game’s ladder of 5, 10, 15, 20, 25 and 30, also fails a run.</p>
          </Plaque>
        </div>
      </div>

      <Divider />
      <h2 className="b-section">How Each Model Ruled</h2>
      <div className="b-models">
        {benchModels.map((m) => {
          const runs = detailsOf(m.id)?.probes[c.id]
          if (!runs) return null
          return (
            <Plaque key={m.id} id={m.id} title={<ModelName id={m.id} name={m.name} />} aside={<><Pips runs={runs} /> <Verdict status={statusOf(runs)} /></>}>
              <ol className="b-runs">
                {runs.map((r, i) => (
                  <li key={i} className={r.pass ? "is-pass" : "is-fail"}>
                    <span className="b-run-n">Run {i + 1}</span>
                    <span className="b-run-mark">{r.pass ? "Right" : "Wrong"}</span>
                    <div className="b-run-body">
                      {r.ruling === null ? (
                        <p className="b-unkept">Ruling not kept. This run was made before the bench kept each run’s own ruling.</p>
                      ) : (
                        <p className="b-ruling">{sentence(named(r.ruling))}</p>
                      )}
                      {r.faults.length > 0 && (
                        <ul className="b-faults">
                          {r.faults.map((f) => (
                            <li key={f}>{sentence(named(f))}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <span className="b-run-time">{(r.ms / 1000).toFixed(1)}s</span>
                  </li>
                ))}
              </ol>
            </Plaque>
          )
        })}
      </div>
      {waiting.length > 0 && <p className="b-fine b-waiting">Not run yet: {waiting.map((m) => m.name).join(", ")}.</p>}
    </Sheet>
  )
}
