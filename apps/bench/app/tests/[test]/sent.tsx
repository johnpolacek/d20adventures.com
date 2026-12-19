import { repoFile } from "@/lib/results"
import { checkLines, type Sent as SentCall } from "@d20/bench"
import { repoCommit } from "@/lib/models"
import { Plaque } from "../../sheet"
import { Json } from "./answer"

const count = (n: number) => n.toLocaleString("en-US")

// How a ruling is made, step by step, from the player's action to the grader assertion.
const flow = ["Scene", "Prompt + JSON Schema", "Model JSON Reply", "Engine decision", "check-probe.ts Assertions"]

const rollServiceUrl = repoFile("packages/gm-core/src/services/roll-requirement-service.ts")
const checkProbeUrl = repoFile("apps/desktop/scripts/check-probe.ts")
const checkProbesJsonUrl = repoFile("apps/desktop/scripts/check-probes.json")

/** The LLM call contract: the prompt in outline beside the verbatim JSON Schema appended to it. */
export function Sent({ call, system, gitSha, firstStep, decision }: { firstStep: boolean; decision: boolean; call: SentCall; system: string; gitSha: string }) {
  const sha = gitSha.slice(0, 8)
  return (
    <>
      <h2 className="b-section">{firstStep ? "The First Step’s Call" : "The LLM Call"}</h2>
      <ol className="b-flow" aria-label="How a ruling is made">
        {flow.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="b-case b-sent">
        <Plaque
          title="Prompt Sent"
          aside={
            <span className="b-sent-size">
              {count(call.chars)} chars ·{" "}
              <a className="b-link" href={repoCommit(gitSha)}>
                <code>{sha}</code>
              </a>
            </span>
          }
        >
          <div className="b-sent-part is-first">
            <h3>System</h3>
            <p className="b-sent-excerpt">{system}</p>
          </div>
          <ol className="b-outline">
            {call.sections.map((s, i) => (
              <li key={i} className={s.scene ? "is-scene" : undefined}>
                <h3>
                  {s.title}
                  {s.scene && <span className="b-sent-tag">This Scene</span>}
                  <span className="b-sent-size">{count(s.chars)} characters</span>
                </h3>
                <p className="b-sent-excerpt">{s.excerpt}</p>
                {s.lists.length > 0 && (
                  <dl className="b-sent-lists">
                    {s.lists.map((l) => (
                      <div key={l.label}>
                        <dt>{l.label}</dt>
                        <dd>{l.text}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            ))}
            <li className="is-scene">
              <h3>
                Action<span className="b-sent-tag">This Scene</span>
              </h3>
              <p className="b-sent-excerpt">“{call.action}”</p>
            </li>
            <li>
              <h3>Then</h3>
              <p className="b-sent-excerpt">Return only a JSON value matching this schema, followed by the JSON Schema on the right.</p>
            </li>
          </ol>
        </Plaque>
        <Plaque
          title="Model Reply Schema"
          aside={
            <a className="b-link b-sent-size" href={decision ? checkProbeUrl : rollServiceUrl}>
              <code>{decision ? "check-probe.ts" : "roll-requirement-service.ts"}</code>
            </a>
          }
        >
          <Json className="b-json b-schema" lines={JSON.stringify(call.schema, null, 2).split("\n").map((text) => ({ text }))} />
        </Plaque>
      </div>
    </>
  )
}

/** The check-probes.json assertion block, placed directly above the model cards it grades. */
export function GraderAssertions({ check }: { check: Record<string, unknown> }) {
  return (
    <Plaque
      title="Grader Assertions"
      aside={
        <span className="b-sent-size">
          <a className="b-link" href={checkProbesJsonUrl}>
            <code>check-probes.json</code>
          </a>{" "}
          ·{" "}
          <a className="b-link" href={checkProbeUrl}>
            <code>check-probe.ts</code>
          </a>
        </span>
      }
    >
      <Json lines={checkLines(check).map((text) => ({ text }))} />
    </Plaque>
  )
}
