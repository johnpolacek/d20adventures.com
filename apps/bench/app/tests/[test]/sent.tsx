import type { Sent as SentCall } from "@d20/bench"
import { Plaque } from "../../sheet"
import { Json } from "./answer"

const count = (n: number) => n.toLocaleString("en-US")

// How a ruling is made, step by step, from the player's words to the grade.
const flow = ["The Player’s Words", "Prompt and Schema", "The Model’s JSON", "The Game’s Reading", "Graded by Code"]

/** What the GM is sent for a test: its prompt in outline, the lists the scene fills in whole, and its reply schema whole. */
export function Sent({ call, system, gitSha }: { call: SentCall; system: string; gitSha: string }) {
  const sha = gitSha.slice(0, 8)
  return (
    <>
      <h2 className="b-section">What the GM Is Sent</h2>
      <p className="b-section-dek">
        One call of {count(call.chars)} characters. The game writes the prompt, adds the player’s words and a JSON schema, and the model must answer with JSON that fits
        it. Rebuilt with no model called from commit <code>{sha}</code>, the one these runs ran on.
      </p>
      <ol className="b-flow" aria-label="How a ruling is made">
        {flow.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="b-case b-sent">
        <Plaque title="The Prompt, in Outline">
          <p className="b-fine">
            Each section opens as the model reads it. The lists this hero and scene fill in are shown whole.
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
              <p className="b-sent-excerpt">Return only a JSON value matching this schema, followed by the schema.</p>
            </li>
          </ol>
        </Plaque>
        <Plaque title="The Reply Schema">
          <p className="b-fine">
            Sent whole. Its lists name only what this hero has, such as their attacks, their Bonus Actions and their spells.
          </p>
          <Json className="b-json b-schema" lines={JSON.stringify(call.schema, null, 2).split("\n").map((text) => ({ text }))} />
        </Plaque>
      </div>
    </>
  )
}
