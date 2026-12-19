import { benchModels, type PlanRun, type TranscriptEntry } from "@d20/bench"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { planTitle } from "@/lib/copy"
import { cases, detailsOf, encounterTitle, named, nameOf, planCase, ran } from "@/lib/details"
import { href, modelOf } from "@/lib/models"
import { endedWords, failures, Faults } from "../../../../runs"
import { adventureArt, ModelName, Plaque, Sheet } from "../../../../sheet"

type Props = { params: Promise<{ plan: string; model: string; run: string }> }

export const dynamicParams = false
export const generateStaticParams = () => {
  const params = ran.flatMap((m) => cases.plans.flatMap((p) => (detailsOf(m.id)?.plans[p.id] ?? []).map((_, i) => ({ plan: p.id, model: m.id, run: String(i + 1) }))))
  // Static export requires at least one param even before the first model run lands.
  return params.length ? params : [{ plan: cases.plans[0].id, model: benchModels[0].id, run: "1" }]
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { plan, model, run } = await params
  const m = modelOf(model)
  return m ? { title: `${m.name}, ${planTitle(plan)}, Run ${run}`, description: `The full transcript of ${m.name} running ${planTitle(plan)} as game master.` } : {}
}

const first = (id: string) => nameOf(id).split(" ")[0]

// A line an NPC said twice, as the code check found it: its speaker, the turns, and how each telling starts.
const repeated = (run: PlanRun, turn: number, e: Extract<TranscriptEntry, { t: "beat" }>) =>
  e.kind === "line" && run.repeats.some((r) => r.speaker === e.who && r.turns.includes(turn) && r.text.split(" / ").some((part) => e.text.startsWith(part)))

function Entry({ e, run, turn }: { e: TranscriptEntry; run: PlanRun; turn: number }) {
  switch (e.t) {
    case "turn":
      return (
        <h3 className="t-turn" id={`turn-${e.n}`}>
          <span>Turn {e.n}</span> {encounterTitle(e.encounter)}
        </h3>
      )
    case "chapter":
      return <h3 className="t-chapter">The story goes on</h3>
    case "command": {
      const took = <span className="t-took">{e.seconds.toFixed(1)}s</span>
      if (e.failed) return <p className="t-step is-bad">The {e.kind} failed: {e.failed} {took}</p>
      if (e.kind === "reply")
        return (
          <p className="t-player">
            <b>{e.who ? first(e.who) : "Player"}</b>
            <span>{e.text}</span>
            {took}
          </p>
        )
      if (e.kind === "roll") return <p className="t-step">Rolls a d20: {e.d20?.split("/").join(" and ")} {took}</p>
      if (e.kind === "start") return <p className="t-step">The adventure begins.</p>
      if (e.beats === 0) return <p className="t-step is-warn">Dead turn: the story was asked to go on and nothing came back. {took}</p>
      return <p className="t-step">{e.kind === "react" ? "A hero answers a reaction." : "The story goes on."} {took}</p>
    }
    case "ask":
      return (
        <p className="t-ask">
          <b>The GM rules:</b> {first(e.who)} rolls {named(e.text)}
        </p>
      )
    case "health":
      return (
        <p className="t-health">
          {e.of.map((h) => `${first(h.who)} at ${h.percent ?? "?"}% health${h.levelDue ? `, level ${h.levelDue} owed` : ""}`).join(" · ")}
        </p>
      )
    case "note":
      return <p className="t-step">{named(e.text)}</p>
    case "beat":
      if (e.kind === "line")
        return (
          <p className={repeated(run, turn, e) ? "t-line is-repeat" : "t-line"}>
            <b>{e.who ? first(e.who) : "Someone"}</b> “{e.text}”{repeated(run, turn, e) && <em>Repeated line</em>}
          </p>
        )
      if (e.kind === "roll")
        return (
          <p className="t-roll">
            {e.who ? `${first(e.who)}: ` : ""}
            {named(e.text)}
          </p>
        )
      if (e.kind === "feature") return <p className="t-roll">{e.text}</p>
      return <p className={`t-${e.kind === "narration" ? "narration" : "action"}`}>{e.text}</p>
  }
}

/** One run of a playthrough: how it was graded, every fault found in it, and its transcript from the first line to the last. */
export default async function Run({ params }: Props) {
  const { plan, model, run: n } = await params
  const m = modelOf(model)
  const c = planCase(plan)
  const runs = detailsOf(model)?.plans[plan]
  const run = runs?.[Number(n) - 1]
  if (!m || !c) notFound()
  if (!run || !runs)
    return (
      <Sheet
        art={adventureArt(c.adventures)}
        kicker={<ModelName id={m.id} name={m.name} />}
        title={`${planTitle(plan)}, Run ${n}`}
        dek="Not run yet. The transcript will appear here once this model has played."
      >
        <p className="b-fine b-waiting">
          See <Link href={href.plan(plan)}>the script</Link> it will meet.
        </p>
      </Sheet>
    )
  let turn = 0
  return (
    <Sheet
      art={adventureArt(c.adventures)}
      kicker={<ModelName id={m.id} name={m.name} />}
      title={`${planTitle(plan)}, Run ${n}`}
      dek={`${c.adventures.map((a) => a.title).join(", then ")}. ${run.pass ? "Passed" : `Failed on ${failures(run, plan).join(" and ")}`}. ${endedWords(run.ended)} in ${run.minutes.toFixed(1)} minutes.`}
    >
      <nav className="b-run-tabs" aria-label="Runs">
        {runs.map((r, i) => (
          <Link key={i} href={href.run(plan, model, i + 1)} aria-current={i + 1 === Number(n) ? "page" : undefined} className={r.pass ? "is-pass" : "is-fail"}>
            Run {i + 1} · {r.pass ? "Passed" : "Failed"}
          </Link>
        ))}
      </nav>
      <div className="b-case">
        <Plaque title="The Transcript">
          <p className="b-fine">
            Everything the game told the players, in order. A hero’s lines come from <Link href={href.plan(plan)}>the script</Link>
            {c.party.some((p) => p.ai) && `, or from the model for ${c.party.filter((p) => p.ai).map((p) => p.name.split(" ")[0]).join(" and ")}`}. The rest is the model as game master. Times are
            how long the GM took to answer.
          </p>
          <div className="b-transcript">
            {run.transcript.map((e, i) => {
              if (e.t === "turn") turn = e.n
              // The game tells a hero's action back as the story's first beat. Where it is the player's own words, once is enough.
              const sent = run.transcript[i - 1]
              if (e.t === "beat" && e.kind === "action" && sent?.t === "command" && sent.text === e.text) return null
              return <Entry key={i} e={e} run={run} turn={turn} />
            })}
          </div>
        </Plaque>
        <div className="b-case-side">
          <Plaque title={run.pass ? "Passed" : "Failed"}>
            <Faults run={run} />
            {run.seed && <p>Dice seed <code>{run.seed}</code></p>}
            {run.coverage && <p>{run.coverage.checkedRolls} rolls inspected. {run.coverage.checkedOutcomes} ordinary skill outcomes verified. {run.coverage.missingEvidence} rolls missing evidence.</p>}
          </Plaque>
          <Plaque title="The Path">
            <ol className="b-path">
              {run.path.map((p, i) => (
                <li key={i}>
                  {encounterTitle(p.encounter)}
                  <span>
                    {p.rounds} {p.rounds === 1 ? "turn" : "turns"}
                  </span>
                </li>
              ))}
            </ol>
            <p className="b-fine">{endedWords(run.ended)}.</p>
          </Plaque>
          {run.rulings.length > 0 && (
            <Plaque title="Moves the Rules Stopped">
              <ul>
                {run.rulings.map((r, i) => (
                  <li key={i}>
                    Turn {r.turn}, {r.name}: {r.text}
                  </li>
                ))}
              </ul>
            </Plaque>
          )}
        </div>
      </div>
    </Sheet>
  )
}
