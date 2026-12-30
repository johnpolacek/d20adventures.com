import { benchModels, DEAD_CONTINUES_PER_ENCOUNTER, MAX_DEAD_CONTINUES } from "@d20/bench"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { planCopy, planTitle } from "@/lib/copy"
import { cases, detailsOf, planCase, statusOf, suite } from "@/lib/details"
import { href } from "@/lib/models"
import { endedWords, failures, SuiteRules } from "../../runs"
import { adventureArt, ModelName, Pips, Plaque, Sheet, Verdict } from "../../sheet"

type Props = { params: Promise<{ plan: string }> }

const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0])

export const dynamicParams = false
export const generateStaticParams = () => cases.plans.map((p) => ({ plan: p.id }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { plan } = await params
  const c = planCase(plan)
  return c ? { title: planTitle(c.id), description: `A D20 Bench playthrough of ${c.adventures[0].title}. ${planCopy[c.id]?.note ?? ""}` } : {}
}

/** One playthrough: who plays, the dice, the script, then every model's runs with how each ended and a way to its transcript. */
export default async function Playthrough({ params }: Props) {
  const { plan } = await params
  const c = planCase(plan)
  if (!c) notFound()
  const waiting = benchModels.filter((m) => !detailsOf(m.id))
  const scripted = c.party.filter((p) => !p.ai)
  const ai = c.party.filter((p) => p.ai)
  return (
    <Sheet
      art={adventureArt(c.adventures)}
      kicker={`${suite.categories.find((c) => c.plans)?.name} · ${c.adventures.map((a) => a.title).join(", then ")}`}
      title={planTitle(c.id)}
      dek={planCopy[c.id]?.note}
    >
      <div className="b-case">
        <Plaque title="The Script">
          <p>
            A script plays {listed(scripted.map((p) => p.name))}
            {ai.length > 0 && `, and the model plays ${listed(ai.map((p) => p.name))} as well as the game master`}.
            {c.startAt && ` The run starts directly at ${c.startAt.title}${c.level ? `, with the heroes at level ${c.level}` : ""}.`}
            {c.road && ` The model is told what came before: “${c.road}”`} In each encounter {scripted.length > 1 ? "each hero sends their" : "the hero sends these"} lines in
            order, one a turn{c.spotlight === "order" ? " (with party members acting in turn order)" : ""}, and the model runs everything else: the world, the NPCs and the rules.
          </p>
          <ol className="b-script">
            {c.script.map((s) => (
              <li key={s.encounter.id}>
                <h3>{s.encounter.title}</h3>
                <ul>
                  {s.lines.map((line, i) => (
                    <li key={i}>
                      {c.party.length > 1 && <b>{line.who.split(" ")[0]}: </b>}
                      {line.text}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Plaque>
        <div className="b-case-side">
          <Plaque title="The Dice">
            {c.openingInitiativeRolls && (
              <p>Opening initiative uses fixed d20 rolls before bonuses. {Object.entries(c.openingInitiativeRolls)
                .map(([id, roll]) => `${c.party.find(hero => hero.id === id)?.name.split(" ")[0] ?? id} rolls ${roll}`).join(", ")}.</p>
            )}
            <p>The script supplies these d20 rolls in order and repeats the list as needed.</p>
            <p className="b-dice">
              {c.rolls.map((n, i) => (
                <span key={i}>{n}</span>
              ))}
            </p>
            {c.fallback.length > 0 && (
              <>
                <h3>When the Lines Run Out</h3>
                <ul>
                  {c.fallback.map((f) => (
                    <li key={f.who}>{f.text}</li>
                  ))}
                </ul>
              </>
            )}
            {c.inWater && (
              <>
                <h3>When in the Water</h3>
                <ul>
                  {c.inWater.map((w) => (
                    <li key={w.who}>{w.text}</li>
                  ))}
                </ul>
              </>
            )}
          </Plaque>
          <Plaque title="What Passes">
            <ul>
              <li>{c.until ? `The run reaches ${c.until.title}.` : "The adventure reaches its ending."}</li>
              <SuiteRules />
              <li>No call errors.</li>
              <li>No NPC says the same line twice.</li>
              <li>No dead NPC comes back.</li>
              <li>At most {DEAD_CONTINUES_PER_ENCOUNTER} dead turns per encounter (minimum {MAX_DEAD_CONTINUES}).</li>
              {(c.worldChecks ?? []).map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </Plaque>
        </div>
      </div>

      <h2 className="b-section">How Each Model Ran It</h2>
      <div className="b-models">
        {benchModels.map((m) => {
          const runs = detailsOf(m.id)?.plans[c.id]
          if (!runs) return null
          return (
            <Plaque key={m.id} id={m.id} title={<ModelName id={m.id} name={m.name} />} aside={<><Pips runs={runs} /> <Verdict status={statusOf(runs)} /></>}>
              <ol className="b-runs">
                {runs.map((r, i) => (
                  <li key={i} className={r.pass ? "is-pass" : "is-fail"}>
                    <span className="b-run-n">Run {i + 1}</span>
                    <span className="b-run-mark">{r.pass ? "Passed" : "Failed"}</span>
                    <div className="b-run-body">
                      <p className="b-ruling">
                        {endedWords(r.ended)} in {r.minutes.toFixed(1)} minutes, over {r.path.length} {r.path.length === 1 ? "encounter" : "encounters"}.
                      </p>
                      {!r.pass && (
                        <ul className="b-faults">
                          {failures(r, plan).map((f) => (
                            <li key={f}>Failed on {f}.</li>
                          ))}
                        </ul>
                      )}
                      <p className="b-run-tally">
                        {r.deadContinues} dead {r.deadContinues === 1 ? "turn" : "turns"}
                        {r.rulings.length > 0 && ` · ${r.rulings.length} ${r.rulings.length === 1 ? "move" : "moves"} ruled out`}
                      </p>
                    </div>
                    <Link className="b-run-link" href={href.run(c.id, m.id, i + 1)} prefetch={false}>
                      Read the Transcript
                    </Link>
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
