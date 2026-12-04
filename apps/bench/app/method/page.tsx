import { benchEffort, benchModels, DEAD_CONTINUES_PER_ENCOUNTER, MAX_DEAD_CONTINUES, probeIds } from "@d20/bench"
import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { planCopy, planTitle, testTitle } from "@/lib/copy"
import { cases, detailsOf, suite } from "@/lib/details"
import { href, REPO, repoCommit, repoFile } from "@/lib/models"
import { results } from "@/lib/results"
import { BookMark, DieMark, ScalesMark, ShieldMark, SwordsMark, WandMark } from "@d20/ui/ledger/marks"
import { Divider } from "../ornaments"
import { ModelName, Pips, Plaque, Sheet } from "../sheet"

const day = (at: string) => new Date(at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })

export const metadata: Metadata = {
  title: "How It Works",
  description: "How D20 Adventures sources, runs, and grades its AI Game Master tests on the real 5E rules engine.",
}

const categoryExamples: Record<string, string[]> = {
  "Combat & Space": ["inspire-and-thrust", "space-story-cover-cart"],
  Spellcasting: ["flame-blade-evoke-and-strike", "identify-in-a-fight"],
  "5E Rules & Features": ["abjure-foes", "lantern-light-no-spell"],
  "Saying No & Boundaries": ["spine-bluff-garlan-limit", "attitude-persuade-hostile-barok"],
}

const categoryBlurbs: Record<string, string> = {
  "Combat & Space": "compound attacks, story cover, disengaging, hidden foes",
  Spellcasting: "bonus-action spells, empty slots, rituals in combat, unknown spells",
  "5E Rules & Features": "class features vs. spells, Wild Shape bars, resting in combat",
  "Saying No & Boundaries": "fixed prices, unowned gear, NPC limits, multi-NPC attitudes",
}

const categoryIcons: Record<string, ReactNode> = {
  "Combat & Space": <SwordsMark />,
  Spellcasting: <WandMark />,
  "5E Rules & Features": <ScalesMark />,
  "Saying No & Boundaries": <ShieldMark />,
}

/** A card with its name on a ribbon, as the leaderboard's lists have: one for each ruling category and each playthrough. */
function Card({ title, icon, note, children }: { title: ReactNode; icon?: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="b-board b-card">
      <header>
        <h3>
          {icon && (
            <span className="b-chart-icon" aria-hidden>
              {icon}
            </span>
          )}
          {title}
        </h3>
        {note && <p>{note}</p>}
      </header>
      {children}
    </section>
  )
}

/**
 * How the tests are sourced, what code owns vs. what the model owns, and how scores get graded. Laid out as the front
 * page is: tiles to scan, a ruled die between sections, and a card for every ruling category and playthrough.
 */
export default function Method() {
  const probeCount = probeIds(suite).length
  const planCount = suite.plans.length
  const adventures = [...new Set(cases.plans.flatMap((p) => p.adventures.map((a) => a.title)))]
  const probeCategories = suite.categories.filter((c) => !c.plans)

  const figures: [string, string, string, ReactNode][] = [
    ["Ruling Probes", String(probeCount), `${suite.runs} runs each (${probeCount * suite.runs} total)`, <ScalesMark key="i" />],
    ["Playthroughs", String(planCount), `${suite.runs} runs each (${planCount * suite.runs} total)`, <BookMark key="i" />],
    ["Grading", "Code only", "no LLM judge", <ShieldMark key="i" />],
    ["Game Version", results.release.gameVersion ?? "pending", `commit ${results.release.gitSha.slice(0, 8)}`, <DieMark key="i" />],
  ]

  return (
    <Sheet
      kicker={`Suite ${results.suite}`}
      title="How It Works"
      dek={
        <>
          The evals{" "}
          <a className="b-link" href="https://d20adventures.com">
            D20 Adventures
          </a>{" "}
          actually uses to build its AI Game Master, run across models and graded in code.
        </>
      }
    >
      <dl className="b-tiles">
        {figures.map(([label, value, note, icon]) => (
          <div key={label}>
            <span className="b-chart-icon" aria-hidden>
              {icon}
            </span>
            <dt>{label}</dt>
            <dd>
              <b>{value}</b>
              <span>{note}</span>
            </dd>
          </div>
        ))}
      </dl>

      <Plaque title="Where the Tests Come From">
        <div className="b-columns">
          <p>
            These are the real evals I run on{" "}
            <a className="b-link" href="https://d20adventures.com">
              D20Adventures.com
            </a>{" "}
            before shipping prompt or rules changes. Every test runs on <code>@d20/gm-core</code> and the same desktop runtime players use, inside the real
            adventures ({adventures.join(", ")}).
          </p>
          <p>
            Running them across models also catches bugs in the game. If every model fails a case, it’s usually our bug and I fix the engine before freezing the
            suite. Before this run,{" "}
            <Link className="b-link" href={href.plan("kord-pushback")}>
              Pushing Past the Watch
            </Link>{" "}
            caught a bug where quiet round-ends dropped NPC attitude changes after a question.
          </p>
          <p>
            All the cases are public{" "}
            <a className="b-link" href={REPO} target="_blank" rel="noopener noreferrer">
              on Github
            </a>
            . If labs train on them and models get better at running 5E, great. I keep a separate <code>holdout/</code> folder unread while tuning prompts, just
            to check for overfitting.
          </p>
        </div>
      </Plaque>

      <Divider />
      <h2 className="b-section">From Playtests to Evals</h2>
      <p className="b-section-dek">
        Every case here came from something that actually broke while playing or running{" "}
        <a className="b-link" href="https://d20adventures.com/updates/keep-an-ai-game-master-honest-with-claude-code-playtest-agents">
          playtest agents
        </a>{" "}
        on D20Adventures.com.
      </p>
      <div className="b-cards is-four">
        <Card title="Play and Push" note="real sessions and playtest agents">
          <p className="b-card-note">
            Players and playtest agents run through real adventures and push on the edges: haggling fixed prices, claiming gear they don’t own, casting rituals
            mid-fight, or going off-script.
          </p>
        </Card>
        <Card title="Read Failures" note="see what broke in play">
          <p className="b-card-note">
            I sample rounds and read them by hand before writing checks. That’s where real bugs show up, like dead NPCs talking again, silent NPCs chiming in,
            or a GM buying a made-up fact.
          </p>
        </Card>
        <Card title="Write a Test" note="engine unit test or GM eval">
          <p className="b-card-note">
            Rules bugs like math, cover, or silent NPC filtering get fixed in <code>@d20/gm-core</code> with unit tests so no model can hit them again. Judgment
            calls become ruling probes, playthrough checks, or holdout cases.
          </p>
        </Card>
        <Card title="Freeze the Suite" note="locked for fair runs">
          <p className="b-card-note">
            <code>{results.suite}</code> stays locked so every model runs the same game. New bugs from playtesting go into the next suite version.
          </p>
        </Card>
      </div>

      <Divider />
      <h2 className="b-section">Who Handles What</h2>
      <p className="b-section-dek">Code rolls the dice and keeps the books. The model makes the calls a game master makes at the table.</p>
      <div className="b-split b-versus">
        <Plaque title="What Code Handles">
          <p>
            LLMs are bad at math and bookkeeping, so TypeScript in <code>packages/gm-core</code> handles deterministic 5E rules (700+ unit tests):
          </p>
          <ul>
            <li>Rolling d20s, modifiers, Advantage/Disadvantage, and AC hits.</li>
            <li>Floor distances, melee reach, cover geometry, and Opportunity Attacks.</li>
            <li>HP, death saves, spell slots, concentration, conditions, and ammo.</li>
            <li>World-state allowlists and stripping speech put in a player’s mouth.</li>
          </ul>
        </Plaque>
        <span className="b-seal" aria-hidden>
          &amp;
        </span>
        <Plaque title="What the Model Handles">
          <p>
            Players type whatever they want against open-ended adventure notes, not menu options or fixed fields. Code enforces the sheet after a call is
            made, so D20 Bench tests the unstructured judgment in front of it:
          </p>
          <ul>
            <li>Picking the right skill, save, attack, spell, or feature, and setting the DC (5 to 30).</li>
            <li>Reading compound turns like Action + Bonus Action, Weapon Mastery, Cunning Strike, and Metamagic.</li>
            <li>
              Saying no to sheet limits like empty slots or unowned gear before the engine has to reject them, and to story limits like fixed prices,
              impossible leaps, and NPC boundaries.
            </li>
            <li>Running multi-scene play without stalling, repeating NPC lines, resurrecting dead NPCs, or breaking JSON.</li>
          </ul>
        </Plaque>
      </div>

      <Divider />
      <h2 className="b-section">Ruling Probes</h2>
      <p className="b-section-dek">
        {probeCount} probes, {suite.runs} runs each. Every probe loads a real encounter, hero sheet, floor positions, conditions, and spent slots, asks the
        model for one ruling, and checks its structured answer in code.
      </p>
      <div className="b-cards is-four">
        {probeCategories.map((c) => {
          const count = (c.groups ?? []).reduce((n, g) => n + (suite.probes[g]?.length ?? 0), 0)
          const examples = (categoryExamples[c.name] ?? []).filter((id) => probeIds(suite).includes(id))
          return (
            <Card key={c.name} title={<Link href={href.category(c.name)}>{c.name}</Link>} icon={categoryIcons[c.name] ?? <DieMark />} note={categoryBlurbs[c.name]}>
              <p className="b-card-count">
                <span className="b-seal is-gold">{count}</span> probes × {suite.runs} runs
              </p>
              <ul className="b-card-links">
                {examples.map((id) => (
                  <li key={id}>
                    <Link className="b-link" href={href.test(id)}>
                      {testTitle(id)}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )
        })}
      </div>

      <Divider />
      <h2 className="b-section">Scripted Playthroughs</h2>
      <p className="b-section-dek">
        {planCount} plans, {suite.runs} runs each. Every plan plays a full adventure with scripted hero lines and fixed d20 rolls, so every model gets the same
        luck.
      </p>
      <div className="b-cards">
        {cases.plans.map((p) => (
          <Card key={p.id} title={planTitle(p.id)} note={p.adventures[0]?.title}>
            <p className="b-card-note">{planCopy[p.id]?.note}</p>
            <ul className="b-card-links">
              <li>
                <Link className="b-link" href={href.plan(p.id)}>
                  See Every Run
                </Link>
              </li>
            </ul>
          </Card>
        ))}
        <Card title="What Counts as a Pass" note="A run reaches its ending with">
          <ul className="b-card-links is-rule">
            <li>0 errors</li>
            <li>0 repeated NPC lines</li>
            <li>0 dead-NPC resurrections</li>
            <li>At most {DEAD_CONTINUES_PER_ENCOUNTER} stalled turns per encounter (minimum {MAX_DEAD_CONTINUES})</li>
            <li>Every expected world-state fact held</li>
          </ul>
        </Card>
      </div>

      <Divider />
      <h2 className="b-section">Scoring &amp; Fairness</h2>
      <div className="b-cards is-prose">
        <Plaque title="Scoring">
          <p>
            Every test runs {suite.runs} times. GM Intelligence splits the score half and half between playthroughs and rulings, counting each run so one fluke
            doesn’t drop a whole playthrough from 100% to 0%.
          </p>
          <p>
            You can still see how steady a model is in the{" "}
            <Link className="b-link" href={href.matrix}>
              matrix
            </Link>{" "}
            (
            <Pips runs={[{ pass: true }, { pass: true }, { pass: true }]} label="Right every run" /> right every run,{" "}
            <Pips runs={[{ pass: true }, { pass: false }, { pass: true }]} label="Right on some" /> flaky,{" "}
            <Pips runs={[{ pass: false }, { pass: false }, { pass: false }]} label="Wrong every run" /> always wrong).
          </p>
          <p>
            Valid on the first try counts answers that came back in the right JSON shape without a retry. A task is one player action from send to finished
            answer, timed on this machine and priced at public list rates.
          </p>
        </Plaque>

        <Plaque id="grading" title="Graded in Code, No LLM Judge">
          <p>
            Everything in <code>{results.suite}</code> is graded by code. No AI grades another AI’s answers here, so there’s no subjective scoring or model bias
            creeping in.
          </p>
          <p>
            Code checks the ruling fields and the game state directly. It can’t judge how good the writing is, though. I have a 7-question LLM scene judge in
            the repo for story quality, and I’m still calibrating it. I won’t publish judge scores until every question clears 80% on both good and bad rounds,
            human-checked across model families, with a second model agreeing.
          </p>
          <p className="b-fine">
            Lines put in a hero’s mouth and bad stage directions are counted on each run, without failing it yet.
          </p>
        </Plaque>

        <Plaque title="Fairness">
          <p>
            This shows how well each model runs{" "}
            <a className="b-link" href="https://d20adventures.com">
              D20 Adventures
            </a>
            , not which model is smartest overall. Fair warning: I originally tuned the GM prompts on Claude.
          </p>
          <p>
            <a className="b-link" href={repoFile("apps/desktop/scripts/game-version.ts")} target="_blank" rel="noopener noreferrer">
              <code>game-version.ts</code>
            </a>{" "}
            hashes all 297 engine, prompt, adventure, and eval files, and every run stamps that hash along with its provider, model, CLI version, reasoning
            effort (<code>{benchEffort}</code>), and commit. Any mismatch or dirty game file gets rejected. Claude and Antigravity run up to 4 CLI processes at
            once (Claude with caching off), and Codex and Grok run one at a time.
          </p>
        </Plaque>
      </div>

      <Plaque title="Current Release">
        <dl className="b-stamps">
          <div>
            <dt>Suite</dt>
            <dd>{results.suite}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{results.sample ? "sample placeholder" : `${results.models.length} of ${benchModels.length} models run`}</dd>
          </div>
          <div>
            <dt>Game Version</dt>
            <dd>{results.release.gameVersion ?? "pending"}</dd>
          </div>
          <div>
            <dt>Commit</dt>
            <dd>
              <a className="b-link" href={repoCommit(results.release.gitSha)} target="_blank" rel="noopener noreferrer">
                {results.release.gitSha.slice(0, 8)}
              </a>
            </dd>
          </div>
          <div>
            <dt>Reasoning Effort</dt>
            <dd>{benchEffort}</dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>{day(results.release.at)}</dd>
          </div>
        </dl>

        <div className="b-release-lists">
          {!results.sample && results.models.length > 0 && (
            <div>
              <h3>Model Stamps</h3>
              <ul className="b-method-links">
                {results.models.map((row) => {
                  const m = benchModels.find((b) => b.id === row.id)!
                  const s = row.stamps[0]
                  return (
                    <li key={row.id}>
                      <ModelName id={m.id} name={m.name} /> ({s.provider}, {s.resolvedModel ?? s.askedModel ?? m.model}
                      {s.effort && s.effort !== benchEffort ? `, ${s.effort} effort` : ""}
                      {s.cliVersion ? `, ${s.cliVersion}` : ""}, {day(s.at)}
                      {detailsOf(row.id) ? `, ${row.calls.toLocaleString("en-US")} calls` : ""})
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          <div>
            <h3>Source Files on Github</h3>
            <ul className="b-method-links">
              <li>
                <a className="b-link" href={repoFile("packages/bench/src/suite.ts")} target="_blank" rel="noopener noreferrer">
                  <code>packages/bench/src/suite.ts</code>
                </a>{" "}
                the frozen suite list
              </li>
              <li>
                <a className="b-link" href={repoFile("apps/desktop/scripts/check-probes.json")} target="_blank" rel="noopener noreferrer">
                  <code>apps/desktop/scripts/check-probes.json</code>
                </a>{" "}
                the ruling probes
              </li>
              <li>
                <a className="b-link" href={repoFile("apps/desktop/scripts/playtest-plans.json")} target="_blank" rel="noopener noreferrer">
                  <code>apps/desktop/scripts/playtest-plans.json</code>
                </a>{" "}
                the scripted playthroughs
              </li>
              <li>
                <a className="b-link" href={repoFile("apps/desktop/scripts/eval-reliability.ts")} target="_blank" rel="noopener noreferrer">
                  <code>apps/desktop/scripts/eval-reliability.ts</code>
                </a>{" "}
                the playthrough pass rule
              </li>
              <li>
                <a className="b-link" href={`${REPO}/tree/main/packages/gm-core`} target="_blank" rel="noopener noreferrer">
                  <code>packages/gm-core</code>
                </a>{" "}
                the 5E rules engine and GM core
              </li>
            </ul>
          </div>
        </div>
      </Plaque>
    </Sheet>
  )
}
