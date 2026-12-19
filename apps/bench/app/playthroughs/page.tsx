import { repoFile } from "@/lib/results"
import { DEAD_CONTINUES_PER_ENCOUNTER, MAX_DEAD_CONTINUES } from "@d20/bench"
import type { Metadata } from "next"
import Link from "next/link"
import { planCopy, planTitle } from "@/lib/copy"
import { cases, suite } from "@/lib/details"
import { href } from "@/lib/models"
import { results } from "@/lib/results"
import { Matrix } from "../matrix"
import { SuiteRules } from "../runs"
import { Divider } from "../ornaments"
import { adventureArt, Sheet } from "../sheet"

export const metadata: Metadata = {
  title: "Scripted Playthroughs",
  description: "Scripted D20 Adventures playthroughs with scripted hero lines and fixed d20 rolls, run across AI models and graded in code.",
}

const partyLine = (party: { ai?: boolean }[]) => {
  const ai = party.filter((p) => p.ai).length
  const scripted = party.length - ai
  if (ai === 0) return scripted === 1 ? "1 scripted hero" : `${scripted} scripted heroes`
  return `${scripted} scripted ${scripted === 1 ? "hero" : "heroes"}, ${ai} AI ${ai === 1 ? "companion" : "companions"}`
}

/** Index of every scripted playthrough: adventure cards, pass criteria, and the playthrough matrix across models. */
export default function Playthroughs() {
  return (
    <Sheet
      art={adventureArt(cases.plans[0].adventures)}
      kicker={`Suite ${results.suite} · ${suite.categories.find((c) => c.plans)?.name}`}
      title="Scripted Playthroughs"
      dek={`${cases.plans.length} plans, each run ${suite.runs} times per model with scripted hero lines and fixed d20 rolls so every model meets the same luck.`}
    >
      <div className="b-cards">
        {cases.plans.map((p) => (
          <section key={p.id} className="b-board b-card">
            <header>
              <h3>
                <Link href={href.plan(p.id)}>{planTitle(p.id)}</Link>
              </h3>
              <p>
                {p.adventures.map((a) => a.title).join(" → ")} · {partyLine(p.party)}
              </p>
            </header>
            <p className="b-card-note">{planCopy[p.id]?.note}</p>
            <ul className="b-card-links">
              <li>
                <Link className="b-link" href={href.plan(p.id)}>
                  See Script &amp; Runs
                </Link>
              </li>
            </ul>
          </section>
        ))}
        <section className="b-board b-card">
          <header>
            <h3>What Counts as a Pass</h3>
            <p>A run reaches its checkpoint or ending with</p>
          </header>
          <ul className="b-card-links is-rule">
            <li>0 errors</li>
            <li>0 repeated NPC lines</li>
            <li>0 dead-NPC resurrections</li>
            <li>At most {DEAD_CONTINUES_PER_ENCOUNTER} stalled turns per encounter (minimum {MAX_DEAD_CONTINUES})</li>
            <li>All required encounters and world facts verified</li>
            <SuiteRules />
          </ul>
        </section>
      </div>

      <Divider />
      <h2 className="b-section">Every Playthrough by Model</h2>
      <p className="b-section-dek">
        Open any adventure for its script and dice, or any model’s pips for its full run transcripts.
      </p>
      <Matrix filter="plans" />
      <p className="b-fine">
        Every playthrough plan is public in{" "}
        <a href={repoFile("apps/desktop/scripts/playtest-plans.json")} target="_blank" rel="noopener noreferrer">
          playtest-plans.json
        </a>{" "}
        on GitHub.
      </p>
    </Sheet>
  )
}
