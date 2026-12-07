import { checkLines, type Sent as SentCall } from "@d20/bench"
import { repoCommit, repoFile } from "@/lib/models"
import { Plaque } from "../../sheet"
import { Json } from "./answer"

const count = (n: number) => n.toLocaleString("en-US")

// How a ruling is made, step by step, from the player's action to the grader assertion.
const flow = ["Player Action", "Prompt + JSON Schema", "Model JSON Reply", "gm-core TurnReading", "check-probe.ts Assertions"]

const rollServiceUrl = repoFile("packages/gm-core/src/services/roll-requirement-service.ts")
const checkProbeUrl = repoFile("apps/desktop/scripts/check-probe.ts")
const checkProbesJsonUrl = repoFile("apps/desktop/scripts/check-probes.json")

/** The LLM call contract: the prompt in outline beside the verbatim JSON Schema appended to it. */
export function Sent({ call, system, gitSha }: { call: SentCall; system: string; gitSha: string }) {
  const sha = gitSha.slice(0, 8)
  return (
    <>
      <h2 className="b-section">The LLM Call</h2>
      <p className="b-section-dek">
        One call of {count(call.chars)} characters, rebuilt with no model called from commit{" "}
        <a className="b-link" href={repoCommit(gitSha)}>
          <code>{sha}</code>
        </a>
        . The prompt and JSON Schema go to the model;{" "}
        <a className="b-link" href={rollServiceUrl}>
          <code>roll-requirement-service.ts</code>
        </a>{" "}
        parses the model’s JSON into a <code>TurnReading</code>, and{" "}
        <a className="b-link" href={checkProbeUrl}>
          <code>check-probe.ts</code>
        </a>{" "}
        grades that reading below.
      </p>
      <ol className="b-flow" aria-label="How a ruling is made">
        {flow.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="b-case b-sent">
        <Plaque title="Prompt Sent">
          <p className="b-fine">
            Built by{" "}
            <a className="b-link" href={rollServiceUrl}>
              <code>roll-requirement-service.ts</code>
            </a>
            . Shown in outline with the dynamic scene and character lists intact; the JSON Schema on the right is appended verbatim at the end.
          </p>
          <div className="b-sent-part">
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
        <Plaque title="Model Reply Schema">
          <p className="b-fine">
            JSON Schema appended verbatim to the prompt. The model’s raw JSON reply must validate against this schema; enums are generated from this hero’s
            sheet (attacks, Bonus Actions, spells).
          </p>
          <Json className="b-json b-schema" lines={JSON.stringify(call.schema, null, 2).split("\n").map((text) => ({ text }))} />
        </Plaque>
      </div>
    </>
  )
}

/** The check-probes.json assertion block, placed directly above the model cards it grades. */
export function GraderAssertions({ check }: { check: Record<string, unknown> }) {
  return (
    <Plaque title="Grader Assertions (check-probes.json)">
      <p className="b-fine b-sent-note">
        <a className="b-link" href={rollServiceUrl}>
          <code>roll-requirement-service.ts</code>
        </a>{" "}
        parses each model’s JSON into a <code>TurnReading</code>;{" "}
        <a className="b-link" href={checkProbeUrl}>
          <code>check-probe.ts</code>
        </a>{" "}
        asserts this{" "}
        <a className="b-link" href={checkProbesJsonUrl}>
          <code>check-probes.json</code>
        </a>{" "}
        block against it. Any unnamed Bonus Action or off-ladder DC also fails.
      </p>
      <Json lines={checkLines(check).map((text) => ({ text }))} />
    </Plaque>
  )
}
