import { deadContinuesLimit, planFailures, repeatsWorldCheck, type PlanRun } from "@d20/bench"
import { encounterTitle, named, nameOf, planCase, suite } from "@/lib/details"

export function failures(run: PlanRun, plan: string): string[] {
  const until = planCase(plan)?.until
  const reasons = planFailures(run, until ? `reached ${until.id}` : "completed", suite.gates)
  return reasons.length ? reasons : ["no recorded reason"]
}

export function SuiteRules() {
  return (
    <>
      {suite.gates?.maxStageDrops !== undefined && <li>At most {suite.gates.maxStageDrops} dropped stage directions or unknown speakers</li>}
      {suite.gates?.maxRulingFaults !== undefined && <li>At most {suite.gates.maxRulingFaults} ruling faults, including invalid dice and actions after death</li>}
    </>
  )
}

/** How a run ended, as a reader says it. */
export const endedWords = (ended: string) => (ended === "completed" ? "Reached the ending" : ended.startsWith("reached ") ? `Reached ${encounterTitle(ended.slice(8))}` : ended.charAt(0).toUpperCase() + ended.slice(1))

/** Every fault the code checks found in a run, the ones that fail it first. */
export function Faults({ run }: { run: PlanRun }) {
  const stageFailed = run.stageDrops > (suite.gates?.maxStageDrops ?? Infinity)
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
      {run.rulingFaults?.filter((f) => !repeatsWorldCheck(f, run.worldFaults)).map((f, i) => (
        <div key={i} className="is-bad">
          <dt>Ruling Fault</dt>
          <dd>{f.turn > 0 && `Turn ${f.turn} in ${encounterTitle(f.encounterId)}. `}{named(f.detail)}</dd>
        </div>
      ))}
      {run.stageDrops > 0 && (
        <div className={stageFailed ? "is-bad" : "is-warn"}>
          <dt>Bad Stage Directions</dt>
          <dd>
            {run.stageDrops} dropped by the game. {stageFailed ? "Over the suite limit." : "Counted only."}
            {run.stageDropDetails?.map((text, i) => (
              <p key={i}><strong>{text.includes("] unknown place ") ? "Place" : "Actor or addressee"}</strong> {named(text)}</p>
            ))}
          </dd>
        </div>
      )}
      {!!run.misplaced?.length && (
        <div className="is-warn">
          <dt>Figures Out of Place</dt>
          <dd>
            {run.misplaced.length}. The game picks where a figure stands, so these do not count against the model.
            {run.misplaced.map((text, i) => (
              <p key={i}>{named(text)}</p>
            ))}
          </dd>
        </div>
      )}
    </dl>
  )
}
