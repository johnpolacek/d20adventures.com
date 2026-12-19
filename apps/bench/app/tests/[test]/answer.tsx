import { type Answer, type AnswerLine, checkLines, markedAnswer, replyLabel, type ProbeRun } from "@d20/bench"
import { named } from "@/lib/details"
import { sentence } from "@/lib/copy"

const marks: Record<AnswerLine["mark"], string> = { right: "✓", wrong: "✗", kept: "·", none: "" }
const said: Record<AnswerLine["mark"], string> = { right: "Graded, right", wrong: "Graded, wrong", kept: "Kept, not graded", none: "" }

/** Indented JSON, a mark in the gutter of each line where the line has one. */
export function Json({ lines, className = "b-json" }: { lines: { text: string; mark?: AnswerLine["mark"] }[]; className?: string }) {
  return (
    <pre className={className}>
      {lines.map((l, i) => (
        <span key={i} className={l.mark ? `is-${l.mark}` : undefined}>
          <i aria-label={l.mark ? said[l.mark] || undefined : undefined}>{l.mark ? marks[l.mark] : ""}</i>
          {l.text}
          {"\n"}
        </span>
      ))}
    </pre>
  )
}

/** What the code checks, as check-probes.json gives it. */
export function CheckJson({ check }: { check: Record<string, unknown> }) {
  return (
    <details className="b-notes">
      <summary>What the Code Checks</summary>
      <Json lines={checkLines(check).map((text) => ({ text }))} />
    </details>
  )
}

/** Runs that answered alike, kept as one: the same answer, the same verdict, the same faults, the same replies. */
export type Fold = { runs: number[]; ms: number[]; run: ProbeRun }

export function foldRuns(runs: ProbeRun[]): Fold[] {
  const folds = new Map<string, Fold>()
  runs.forEach((run, i) => {
    // A run with no answer kept stands alone, since nothing shows it answered like another.
    const key = run.answer ? JSON.stringify([run.answer, run.pass, run.faults, run.replies ?? null, run.attempts ?? null]) : `run ${i}`
    const fold = folds.get(key) ?? { runs: [], ms: [], run }
    fold.runs.push(i + 1)
    fold.ms.push(run.ms)
    folds.set(key, fold)
  })
  return [...folds.values()]
}

/** A run's answer as JSON with its graded fields marked and, where it is wrong, what it ruled beside what was wanted. */
export function RunAnswer({ check, answer, faults, pass, replies, attempts }: { check: Record<string, unknown>; answer: Answer | null | undefined; faults: string[]; pass: boolean; replies?: unknown[]; attempts?: ProbeRun["attempts"] }) {
  const { lines, rows } = answer ? markedAnswer(check, answer, faults) : { lines: [], rows: [] }
  const rest = faults.filter((f) => !f.includes(", wanted "))
  return (
    <>
      {rows.length > 0 && (
        <table className="b-wanted">
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Expected</th>
              <th scope="col">Ruled</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <th scope="row">{r.label}</th>
                <td>{named(r.wanted)}</td>
                <td className="is-wrong">{named(r.got)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {answer && rest.length > 0 && (
        <ul className="b-faults">
          {rest.map((f) => (
            <li key={f}>{sentence(named(f))}</li>
          ))}
        </ul>
      )}
      {replies?.map((reply, i) => (
        <div key={i}>
          {attempts?.[i]?.prompt && (
            <details className="b-answer">
              <summary>Step {attempts[i].step} prompt</summary>
              <Json lines={attempts[i].prompt.split("\n").map((text) => ({ text }))} />
            </details>
          )}
          <details className="b-answer">
            <summary>{replyLabel({ attempts, replies }, i)}</summary>
            <Json lines={(typeof reply === "string" ? reply : JSON.stringify(reply, null, 2)).split("\n").map((text) => ({ text }))} />
          </details>
        </div>
      ))}
      {answer && (
        <details className="b-answer" open={!pass}>
          <summary>Graded answer</summary>
          <Json lines={lines} />
        </details>
      )}
    </>
  )
}
