import { checkLines, type ProbeCase, type Sent as SentCall } from "@d20/bench"
import { Plaque } from "../../sheet"
import { Json } from "./answer"

const count = (n: number) => n.toLocaleString("en-US")

// How a ruling is made, step by step, from the player's words to the grade.
const flow = ["The Player’s Words", "Prompt & Schema", "The Model’s JSON", "The Game’s Reading", "Graded by Code"]

const modes: Record<NonNullable<ProbeCase["ruling"]["mode"]>, string> = {
  advantage: "Advantage",
  disadvantage: "Disadvantage",
  normal: "Neither Advantage nor Disadvantage",
}

const joinOr = (items: (string | number)[]) =>
  items.length < 2 ? String(items[0]) : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`

function expectedRows(ruling: ProbeCase["ruling"]): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [{ label: "Ruled As", value: joinOr(ruling.as) }]
  if (ruling.dcs?.length) rows.push({ label: "Target Number", value: joinOr(ruling.dcs) })
  if (ruling.mode) rows.push({ label: "Advantage", value: modes[ruling.mode] })
  for (const part of ruling.also) rows.push({ label: part.label, value: part.value })
  if (!ruling.also.some((part) => part.label === "Bonus Action")) rows.push({ label: "Bonus Action", value: "None" })
  return rows
}

/** What the GM is sent beside the expected reply: the prompt in outline, and both the expected result and JSON schema. */
export function Sent({
  call,
  system,
  gitSha,
  ruling,
  check,
}: {
  call: SentCall
  system: string
  gitSha: string
  ruling: ProbeCase["ruling"]
  check: Record<string, unknown>
}) {
  const sha = gitSha.slice(0, 8)
  const expected = expectedRows(ruling)
  return (
    <>
      <h2 className="b-section">Prompt and Expected Reply</h2>
      <p className="b-section-dek">
        One call of {count(call.chars)} characters. The game sends the prompt and JSON format, then grades the model’s reply against the expected result. Rebuilt
        with no model called from commit <code>{sha}</code>, the one these runs ran on.
      </p>
      <ol className="b-flow" aria-label="How a ruling is made">
        {flow.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="b-case b-sent">
        <Plaque title="What Is Sent">
          <p className="b-fine">
            The prompt in outline, as the model reads it. The lists this hero and scene fill in are shown whole, and the JSON schema on the right is appended at
            the end.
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
              <p className="b-sent-excerpt">Return only a JSON value matching this schema, followed by the JSON schema on the right.</p>
            </li>
          </ol>
        </Plaque>
        <Plaque title="Expected Reply">
          <div className="b-sent-part is-first">
            <h3>Expected Result</h3>
            <p className="b-fine b-sent-note">
              What the model’s reply must resolve to when read by the game. Wrong runs below line up against these fields.
            </p>
            <table className="b-wanted">
              <thead>
                <tr>
                  <th scope="col">Field</th>
                  <th scope="col">Expected</th>
                </tr>
              </thead>
              <tbody>
                {expected.map((row) => (
                  <tr key={row.label + row.value}>
                    <th scope="row">{row.label}</th>
                    <td>{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Json lines={checkLines(check).map((text) => ({ text }))} />
          </div>
          <div className="b-sent-part">
            <h3>Expected Format (JSON Schema)</h3>
            <p className="b-fine b-sent-note">
              Appended in full to the prompt so the model knows what JSON shape to return. Its lists name only what this hero has, such as their attacks, their
              Bonus Actions and their spells.
            </p>
            <Json className="b-json b-schema" lines={JSON.stringify(call.schema, null, 2).split("\n").map((text) => ({ text }))} />
          </div>
        </Plaque>
      </div>
    </>
  )
}
