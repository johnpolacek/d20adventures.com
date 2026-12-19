import { repoFile } from "@/lib/results"
import { probeIds } from "@d20/bench"
import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { suite } from "@/lib/details"
import { categorySlugs } from "@/lib/models"
import { results } from "@/lib/results"
import { DieMark, ScalesMark, ShieldMark, SwordsMark, WandMark } from "@d20/ui/ledger/marks"
import { Matrix } from "../matrix"
import { Divider } from "../ornaments"
import { headerArt, Sheet } from "../sheet"

export const metadata: Metadata = {
  title: "Ruling Tests",
  description: "5E ruling tests across combat, spellcasting, rules and features, and knowing when to say no, graded in code.",
}

const categoryBlurbs: Record<string, string> = {
  "Combat & Space": "compound attacks, story cover, disengaging, hidden foes",
  "Combat & Hazards": "compound attacks, tactical disengages, warded trap saves",
  Spellcasting: "bonus-action spells, empty slots, rituals in combat, unknown spells",
  "Spellcasting & Components": "bonus-action spells, metamagic limits, costly material gems",
  "5E Rules & Features": "class features vs. spells, Wild Shape bars, resting in combat",
  "5E Rules & Senses": "class features, Wild Shape, grapples, sight and darkness",
  "Saying No & Boundaries": "legal limits on actions, equipment and helping allies",
  "NPCs & Pacing": "monster actions, private conversations, exits and multi-turn decisions",
}

const categoryIcons: Record<string, ReactNode> = {
  "Combat & Space": <SwordsMark />,
  "Combat & Hazards": <SwordsMark />,
  Spellcasting: <WandMark />,
  "Spellcasting & Components": <WandMark />,
  "5E Rules & Features": <ScalesMark />,
  "5E Rules & Senses": <ScalesMark />,
  "Saying No & Boundaries": <ShieldMark />,
  "NPCs & Pacing": <DieMark />,
}

/** Index of every ruling probe: four category cards with anchor jumps, then the ruling matrix across models. */
export default function Tests() {
  const probeCount = probeIds(suite).length
  const probeCategories = suite.categories.filter((c) => !c.plans)

  return (
    <Sheet
      art={headerArt.tests}
      kicker={`Suite ${results.suite} · ${probeCount} Ruling Tests`}
      title="Ruling Tests"
      dek={`${probeCount} 5E rulings across ${probeCategories.length} categories, each run ${suite.runs} times per model and graded in code. Jump to a category or open any test for the scene and every model’s ruling.`}
    >
      <div className={probeCategories.length === 4 ? "b-cards is-four" : "b-cards"}>
        {probeCategories.map((c) => {
          const count = (c.groups ?? []).reduce((n, g) => n + (suite.probes[g]?.length ?? 0), 0)
          const slug = categorySlugs[c.name]
          return (
            <section key={c.name} className="b-board b-card">
              <header>
                <h3>
                  <span className="b-chart-icon" aria-hidden>
                    {categoryIcons[c.name] ?? <DieMark />}
                  </span>
                  {slug ? <Link href={`#${slug}`}>{c.name}</Link> : c.name}
                </h3>
                <p>{categoryBlurbs[c.name]}</p>
              </header>
              <p className="b-card-count">
                <span className="b-seal is-gold">{count}</span> tests × {suite.runs} runs
              </p>
              {slug && (
                <ul className="b-card-links">
                  <li>
                    <a className="b-link" href={`#${slug}`}>
                      Jump to {c.name}
                    </a>
                  </li>
                </ul>
              )}
            </section>
          )
        })}
      </div>

      <Divider />
      <h2 className="b-section">Every Ruling Test by Model</h2>
      <p className="b-section-dek">
        Every cell shows all {suite.runs} runs on that model. Open any test or cell to inspect the scene, the right ruling, and what each model answered.
      </p>
      <Matrix filter="probes" />
      <p className="b-fine">
        Every ruling test is public in{" "}
        <a href={repoFile("apps/desktop/scripts/check-probes.json")} target="_blank" rel="noopener noreferrer">
          check-probes.json
        </a>{" "}
        on GitHub.
      </p>
    </Sheet>
  )
}
