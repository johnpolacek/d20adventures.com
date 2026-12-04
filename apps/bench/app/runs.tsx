import { deadContinuesLimit, type PlanRun } from "@d20/bench"
import { encounterTitle, named, nameOf } from "@/lib/details"

/** Why a run failed, in the pass rule's own terms: where it ended, errors, a repeated NPC line, a dead NPC back, a world fact missed, or too many dead turns. */
export function failures(run: PlanRun): string[] {
  const out: string[] = []
  if (run.pass) return out
  const deadCap = deadContinuesLimit(run.path.length)
  if (run.errors.length) out.push(`${run.errors.length} ${run.errors.length === 1 ? "error" : "errors"}`)
  if (run.repeats.length) out.push(`${run.repeats.length} repeated NPC ${run.repeats.length === 1 ? "line" : "lines"}`)
  if (run.deadNpcViolations.length) out.push(`${run.deadNpcViolations.length} dead NPC back in the story`)
  if (run.worldFaults.length) out.push(`${run.worldFaults.length} world ${run.worldFaults.length === 1 ? "fact" : "facts"} missed`)
  if (run.deadContinues > deadCap) out.push(`${run.deadContinues} dead turns (limit ${deadCap})`)
  if (!out.length) out.push(`ended at “${run.ended}”, not where its script should`)
  return out
}

/** How a run ended, as a reader says it. */
export const endedWords = (ended: string) => (ended === "completed" ? "Reached the ending" : ended.startsWith("reached ") ? `Reached ${encounterTitle(ended.slice(8))}` : ended.charAt(0).toUpperCase() + ended.slice(1))

/** Every fault the code checks found in a run, the ones that fail it first. */
export function Faults({ run }: { run: PlanRun }) {
  return (
    <dl className="b-fault-list">
      {run.errors.map((e) => (
        <div key={e} className="is-bad">
          <dt>Error</dt>
          <dd>{named(e)}</dd>
        </div>
      ))}
      {run.repeats.map((r) => (
        <div key={r.text} className="is-bad">
          <dt>Repeated Line</dt>
          <dd>
            {nameOf(r.speaker)}, turns {r.turns.join(" and ")}: “{r.text.split(" / ").join("” and “")}”
          </dd>
        </div>
      ))}
      {run.deadNpcViolations.map((v) => (
        <div key={v} className="is-bad">
          <dt>Dead NPC Back</dt>
          <dd>{named(v)}</dd>
        </div>
      ))}
      {run.worldFaults.map((w) => (
        <div key={w} className="is-bad">
          <dt>World Fact Missed</dt>
          <dd>{named(w)}</dd>
        </div>
      ))}
      {(() => {
        const deadCap = deadContinuesLimit(run.path.length)
        return (
          <div className={run.deadContinues > deadCap ? "is-bad" : run.deadContinues ? "is-warn" : undefined}>
            <dt>Dead Turns</dt>
            <dd>
              {run.deadContinues}, when the story was asked to go on and nothing came back.{" "}
              {run.deadContinues > deadCap ? `Over the limit of ${deadCap}.` : `Allowed up to ${deadCap}.`}
            </dd>
          </div>
        )
      })()}
      {run.pcLineHijacks > 0 && (
        <div className="is-warn">
          <dt>Lines Put in a Hero’s Mouth</dt>
          <dd>{run.pcLineHijacks}, dropped by the game before the player saw them. Counted, not failed.</dd>
        </div>
      )}
      {run.stageDrops > 0 && (
        <div className="is-warn">
          <dt>Bad Stage Directions</dt>
          <dd>{run.stageDrops}, dropped by the game. Counted, not failed.</dd>
        </div>
      )}
    </dl>
  )
}
