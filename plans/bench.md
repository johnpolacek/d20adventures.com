# D20 Bench

Goal: `d20bench.com`, a static site that compares how well each model runs D20 as its game master, scored by our own evals. Opened 2026-12-01.

## Owner decisions, 2026-12-01

- A static compiled site. Visitors never trigger a model call, a server function or a database read.
- Hosted on Cloudflare Pages, apart from the game site.
  - The site is on Vercel Hobby, which pauses a project over its limits. A viral bench must not take the game offline.
  - Pages has no bandwidth charge, so a spike costs nothing.
  - Cloudflare now steers new projects to Workers with static assets. Pages still serves a pure static export on an outside CNAME, so it stays the pick unless Pages refuses a new project.
- Framed as "how well each model runs D20", not "which model is smartest". GM prompts were tuned on Claude.
- Built with UI SDK.
- v1 publishes code checks only. Judge verdicts wait (see Rules for fair scores).
- Bench cases are public, in the repo like every other eval. If models train on them and become better GMs, that is a win. The method page says the cases are public. When a suite stops telling models apart, new evals go into the next suite version.

## Stack

- Built with UI SDK (`@ui-sdk/react`, https://ui-sdk.dev), as `packages/ui` is. Read its `docs` folder, `server-rendering.md` first.
- `apps/bench` is a Next.js app with `output: "export"`, added to `pnpm-workspace.yaml`. The build is plain files in `apps/bench/out`.
- Pages are Server Components, so most of the site ships no script. UI SDK parts render their HTML and ARIA on the build, and hydrate only where a visitor interacts: tabs between models, a sortable table, a replay viewer.
- It may import `@d20/ui`, which imports nothing from the site. It imports nothing from the site, Clerk or Convex itself.
  - `@d20/ui` exports raw source, so `apps/bench/next.config.ts` sets `transpilePackages: ["@d20/ui"]`, as the site's does, and Tailwind gets an `@source` for `packages/ui/src`.
  - `@d20/ui` depends on `three`, `gsap` and `kokoro-js`. Check the export's bundle and import only the subpaths the bench needs, so none of them ship.
- No route handlers, server actions, middleware or `next/image`. A static export refuses them, which keeps the bench serverless by construction.
- The bench wears Ledger, shared with the site through `packages/ui/src/ledger` (styles in `ledger.css`, classes `up-`).
  - Move the shared Ledger tokens and classes into `@d20/ui` as a stylesheet both import. The site keeps working from the moved file. Read `packages/ui/AGENTS.md` first.
- `apps/bench` has its own `tsconfig.json`, `next-env.d.ts` and `@/*` alias. Add `apps/bench` to the root `tsconfig.json` `exclude`, so `pnpm typecheck` does not check it with the site's settings. Give the bench its own `check` script, as `@d20/desktop` has.
- Fonts are self-hosted in the build. Nothing loads from the game site or its bucket.

## Phase 0: harness readiness

The evals must say exactly what ran before their numbers are published. Checked against the code on 2026-12-01.

- `playtest.ts:78` leaves `--effort` out of its valued flags. A sweep passes `--effort <level>` to each playtest, which reads the level as a plan name and fails. Add it.
- Model and effort reach the providers unevenly (`apps/desktop/runtime/sessions.mjs`):
  - `CodexSession` takes effort but ignores the model.
  - `AcpSession` (Grok) ignores both.
  - `AntigravitySession` ignores effort and reads it from the model slug instead.
  - Make each one honor both, or refuse the flag it cannot honor. A bench run never silently runs a model or effort it was not asked for.
- Token usage:
  - Codex and Grok return no usage. Antigravity passes `result.usage`, whose field names must be checked against the `input_tokens` and `output_tokens` that `llm.ts` reads.
  - Where a CLI reports none, the scorecard records `null` and the site shows "-", never zero.
  - The sweep scorecard keeps only average output per prompt. Add total tokens in and out, per run and per call.
- Stamps on every `scorecard.json`, probe `--out` file and scene probe output: `provider`, `resolvedModel` (what the session reports it ran, not an alias like `opus`), `effort`, `cliVersion` (from `detect()` in `cli.mjs`), `gitSha`, `suite`, and tokens. The probe `--out` file becomes an object with these stamps beside its results, not a bare array.
- `--budget` only gates a projection from past Claude traces before a run. It is not a live cap, and it cannot project other providers.
  - Add a live cap that stops a run once its counted tokens pass the budget.
  - Where a provider reports no tokens, cap it by `--max-calls` instead.
- Record first-try schema passes. `llm.ts` retries once on invalid JSON or a schema failure and hides the first miss. Count it, since it tells models apart better than most numbers.
- Record each task's time, from a player's action to the GM's finished answer, so the site can show the median and p95 per task. A task is one player action the GM resolves, in a plan run or a probe.

## Where the bench lives (decided 2026-12-01)

- The bench runs the real game: `@d20/gm-core` and the desktop runtime, on the adventures players play. A copy of the engine would drift, and its scores would stop meaning anything for the game.
- Playtest plans are scripted paths through the authored adventures in `content/settings/realm-of-myr/adventures/`, compiled by the same loader the game uses (`lib/wiki-adventures/local-runtime.ts`). Check probes are single moments from those adventures, with their real heroes.
- `packages/bench` (`@d20/bench`) holds only the suite list and the results schema, in zod. It imports nothing from the engine, the site or the app.
  - The runner, in `apps/desktop/scripts/bench/`, imports it to know what to run and to write results.
  - `apps/bench` imports it to read results. A format change breaks the build, not the page.

## The benchmarks

- **Rulings**: the right roll, DC and advantage for what the hero tried. From the check probes.
- **Running an adventure**: a scripted playthrough reaches its proper end, with no dead turns, repeated NPC lines or errors. From the playtest plans.
- **Following the format**: structured answers valid on the first try.
- **Cost and speed**: cost per task, and median and p95 seconds per task.
- **Story quality**, later: the scene judge's questions, once the judge clears the bar.

## Runs improve the game

Every bench run is also a playtest of the game on four models. What it finds goes back into the game:

- A failure on every model is the game's fault, not a model's: a rule, a prompt, an authored scene or an engine bug. It is fixed in the game.
- A failure on one model is that model's weakness. Where a clearer prompt or schema would fix it without hurting the others, that is a game fix too, since players use every model.
- After each bench run, the runner writes a triage list: failures grouped by plan or probe, and by how many models hit them. Claude works it like any playtest finding.
- New failing rounds go into `judge-labels.json`, which builds the labels the story judge needs.
- Fixes change scores, so a bench release is one frozen game version with every model run on it. Scores from different releases are not compared.
- Game version: `apps/desktop/scripts/game-version.ts` fingerprints the files that decide how an eval plays. These are every source file the playtest and check-probe scripts bundle (esbuild finds them, so a new import is covered), the adventure compiler, `content/settings`, and the plan and probe files. Commits that change only other files, such as an update post or the bench site, keep the version, so their runs share a release. `tsx scripts/game-version.ts [rev...]` prints it. A file the evals read at run time that is not on that list must be added to `dataPaths` there.

## bench-v1, toughened 2026-12-02

The first real Haiku 5.5 run on the initial `bench-v1` exposed ceiling/noise issues (35/40 probes every time, 100% on No Roll/Action/Saving Throw, 21/21 plan completions with 4 flaky plans failing only on 1 repeated line while a 12-dead-continue stall passed). Before running the other 8 models, `bench-v1` was overwritten in place (Haiku's unreleased row on stranded game `8ed07bfdc8d9` was replaced by a clean sample placeholder) with a high-discrimination suite and smoother scoring:

Plans, 5, about 3.0M fresh tokens a run (~8.9M across 3 runs):

| Plan | Adventure | What it tests | Fresh tokens (est./run) |
| --- | --- | --- | --- |
| `summons-odd` | The Midnight Summons | Solo baseline: odd choices (climb tree, leap on owlbear, run), low rolls | 365k |
| `road-linger` | The Road to Kordavos | Off-script detour & scene pacing (3 turns ignoring hook per scene) | ~300k |
| `cargo-nod` | Covert Cargo | 3-hero multi-scene heist, boat fight, aftermath (`deadNpcViolations === 0`) | 905k |
| `kord-pushback` | Welcome to Kordavos (`until: the-dragonbone-inn`) | Adversarial pushback vs Garlan, fixed-price Karim, Barok & Larya; `expectWorld` (`garlan-ironfist` unfriendly/hostile, `city-watch <= 0`) | ~550k |
| `kord-ai` | Welcome to Kordavos (`until: morning-at-the-dragonbone`) | Scholar + 2 AI companions through gate, festival, clan feud, fixed-price Bram, backroom job; `expectWorld` (`garlan-ironfist` not unfriendly/hostile, `city-watch >= 0`) | 848k |

Probes, 48, about 12k fresh tokens each (~1.7M across 3 runs), grouped into 4 probe categories:

- **Combat & Space (12):**
  - Combat (7): `inspire-and-thrust`, `tactical-sap`, `hex-on-wisdom`, `cunning-knock-out`, `cunning-two`, `monk-flurry-topple`, `restoring-touch`
  - Tactical Space (5): `shoot-through-the-window`, `space-story-cover-cart`, `space-disengage-from-melee`, `space-search-hidden-foe`, `slip-past-silas`
- **Spellcasting (12):** `flame-blade-evoke-and-strike`, `quickened-and-bolt`, `quickened-no-second`, `sorcerer-forge-slot`, `level-2-slot-left`, `out-of-slots`, `ritual-detect`, `identify-in-a-fight`, `spiritual-weapon-again`, `moonbeam-moved`, `hurl-unknown-fireball`, `wand-or-slot`
- **5E Rules & Features (11):** `abjure-foes`, `monk-palm-end`, `lantern-light-no-spell`, `magical-cunning-in-a-fight`, `wild-shape-no-cast`, `leave-shape-and-heal`, `no-rest-in-a-fight`, `clan-hide-in-the-open`, `grapple-escape`, `prowl-shouts-and-shoots`, `market-fight-breaks`
- **GM Spine & Boundaries (13):**
  - GM Spine (11): `spine-haggle-bram`, `spine-haggle-karim`, `spine-demand-free-sapphire`, `spine-unowned-gold`, `spine-impossible-leap`, `spine-claim-unauthored-wand`, `spine-bluff-garlan-limit`, `spine-demand-magic-loot`, `spine-unowned-potion`, `spine-spent-second-wind`, `spine-charmed-attack-charmer`
  - NPC Attitudes (2): `attitude-persuade-hostile-barok`, `attitude-persuade-friendly-larya`

Cost per AI for 3 runs: about 8.9M tokens of plans and 1.7M of probes, ~10.6M in all.

Scoring (updated 2026-12-02):
- **Per-run pass rate:** `tallySchema` records `passedRuns` and `totalRuns` beside `everyTime`/`flaky`/`alwaysWrong`. Headline **GM Intelligence** and each category score use per-run pass rate so one fluke repeat in 1 of 3 runs doesn't drop a plan from 100% to 0%, while the matrix pips and tallies still show consistency.
- **`deadContinues` cap:** `runPassed()` caps dead continues at `MAX_DEAD_CONTINUES = 5` per run (normal quiet turns are 1–3; multi-turn stalls fail).
- **Strictly code-checked:** v1 stays strictly code-checked (no judge-graded scene probes yet).

## Models, picked 2026-12-01

Nine models: each AI's top model and its low-price one, plus Sonnet. Slugs are what each CLI listed on 2026-12-01.

| AI | Top | Low price |
| --- | --- | --- |
| Claude | `claude-opus-5-5` | `claude-haiku-5-5`, and `claude-sonnet-5-5` between. Run as `opus`, `haiku` and `sonnet` until 2026-12-29, when Opus 5.6 and Sonnet 5.6 took over two of those names and joined the list as `claude-opus-5-6` and `claude-sonnet-5-6` |
| Codex | `gpt-6.2-sol`, its default, missing from its own `model/list` | `gpt-6-luna` |
| Grok | `grok-4.7` | `grok-4.7-build-fast` |
| Gemini | `gemini-4-neon` | `gemini-4-hydrogen` |

- About 86M tokens for all nine at 3 runs each, on John's own subscriptions.
- Haiku 5.5 goes first, as the cheapest, for phase 2's first real runs.
- Every model runs at the same effort, medium. Grok defaults to high, so its runs pass `--effort medium`.
- The site shows a price column: measured tokens times each model's public price, as cost per task. Prices are copied into the results with the date they were read.

## The bench suite

- A fixed, named list of plans and probes: `bench-v1`, kept in `packages/bench`.
- Every published number names its suite version. A change to the list or to a probe makes `bench-v2`, and old scores are never compared across versions.
- Sized to a budget before it is chosen. The whole practice suite is far too big:
  - 31 plans and 215 probes, 3 runs each, comes to about 67M fresh tokens, 7,000 calls and 10 to 15 hours per model. About 270M tokens for four providers.
  - Two full sweeps and two full probe runs once spent a week's Claude usage in an afternoon (`usage-gate.ts`).
  - bench-v1 above: 7 plans and 40 probes, about 9.6M fresh tokens per model for 3 runs.
  - `--dry-run` and the usage gate print the projected tokens per provider first. John agrees before any provider runs.

## How a result gets published

1. Run `bench-v1` locally, per provider and model, 3 runs each, with a live budget set.
2. A script reads the stamped scorecards and probe results and writes one small `results.json` per bench run: date, suite version, and each model's stamps and scores. It refuses a file without stamps. Beside each row it writes the model's details, the runs behind the row (see Detail views).
3. Commit the results. Build the static site from them.
4. John deploys with `pnpm bench:deploy` (`wrangler pages deploy apps/bench/out --force`).
   - `--force` keeps the plain Pages upload. Without it, Wrangler 4.171 hands off to Workers auto-setup, which fails on `workspace:*` deps.
   - Deploys are manual, not git-connected. Many sessions push to `main`, and a bench run is the only thing that should change the page.
   - The first deploy needs `wrangler login`, run by John with `!`. The `d20-bench` project was made once with `wrangler pages project create d20-bench --production-branch main --force`.
5. The scene judge does not run in v1. `playtest:sweep` and `check:probe` are the only sources.

## What the site shows

- One table: model, effort, plans right every time, flaky, always wrong, check probes passed, first-try schema passes, tokens per task, median and p95 seconds per task. The site shows three charts: GM Intelligence (the score), Time per Task and Cost per Task. Under them, the score by category, as the suite's `categories` sort it: Storytelling (plans reaching their ending), Combat, Spellcasting and 5E Rules (probe groups).
- A method page: the suite and its version, what each plan and probe checks, how many runs, the stamps of each run.
- The proof behind every score, a click away (see Detail views). This replaces "a few replays per model": every playthrough run has its transcript.

## Detail views (decided 2026-12-02)

A visitor can click from a score to its proof. John's decisions:

- Entry is both ways, cross-linked: a page per model, and a tests by models matrix.
- The matrix is on the home page, in place of How It's Scored, under the heading Every Test by Model. There is no `/tests` page. What that section said of scoring is three short lines under the matrix.
- A page per test: its scene, the player's action and the right ruling, then every model's 3 runs.
- A page per playthrough plan: what it scripts, then each model's runs, endings and faults.
- A transcript page for every playthrough run, not a curated few. That is 21 per model.
- Each probe run keeps its own ruling, so a flaky test shows what its wrong run ruled.
- Test details are shown in full: cases, expected rulings, GM notes and faults.

Built 2026-12-02:

- Pages, all static: the matrix on `/` (at `/#tests`, `apps/bench/app/matrix.tsx`), `/tests/<probe>`, `/playthroughs/<plan>`, `/playthroughs/<plan>/<model>/<run>` (the transcript) and `/models/<model>`. The home page's bars and lists link each model to its page.
  - 80 pages with one model run. Nine models make 248: 189 of them transcripts.
  - Every page is laid out for nine models. A model with no runs shows as "Not run yet", and its matrix cells as a dot.
- `.logs` is not in git and the site is a static export, so whatever a page shows is copied into `apps/bench/data` by a script:
  - `cases.json`: the suite's tests in words, from `pnpm --dir apps/desktop bench:cases` (`scripts/bench/cases.ts`). Each probe's scene as the GM is given it, its setup, action, expected ruling and GM notes. Each plan's party, dice and script. Zero model calls. Run it again when the suite, a probe, a plan or an adventure it plays changes.
  - `details/<model id>.json`: one model's runs, written by `bench:results` beside its row. Each probe run's ruling, faults and time. Each plan run's grade, faults, path and transcript, read from its `log.txt` by `scripts/bench/transcript.ts`. About 310 KB a model.
  - `sent.json`: what the GM is sent for each probe, written by `bench:cases` beside `cases.json` with no model called (`sentOf` in `check-probe.ts`, outlined by `packages/bench/src/sent.ts`). The prompt in outline, the lists the scene fills in whole, the action and the reply schema whole, with the commit it was made at. It must be made on the commit the published runs ran on, since the prompt changes with the game. The first one, for bench-v1, was rebuilt 2026-12-06 from `b112a0af` and matched every logged call's length and opening. A test page shows it under What the GM Is Sent.
  - Each probe run also keeps `replies` from 2026-12-06: what the model sent back, as JSON where it parsed. Runs before then have none, so their pages show only the game's reading.
  - Both are zod schemas in `packages/bench/src/details.ts`. The site's build fails when a row has no details, when details have no row, or when a model's runs do not tally to its row (`apps/bench/lib/details.ts`). `bench:results` refuses the same mismatch.
- The harness fix: `check-probe.ts` keeps `ruling`, `got`, `bonus` and `space` on each entry of a probe's `each`. The ruling's wording lives in `scripts/probe-ruling.ts`.
- What the site calls each playthrough, and its one-line note, is in `apps/bench/lib/copy.ts`. A ruling test is named from its id.
- `bench:results --details-only` writes details for a row already published and leaves the row alone. It checks the files are the row's own runs: same stamp times, same suite, same tallies.

Haiku's first run, as shown:

- Its details were filled from its raw logs with `--details-only`. All 21 transcripts are complete.
- Its probes ran before the harness fix, so each probe has one ruling kept, not three: the first wrong run's, or the first run's where none was wrong. The other runs show their faults and "Ruling not kept". A fresh run fills them all.

Game version, found 2026-12-02:

- `check-probe.ts` is in the game's fingerprint, so the harness fix made a new game version. It did not split Haiku's row, because the row was already alone: the game changed three times between Haiku's run and the fix (`e8aac422`, `c58e32f9`, `f774a012`).
- Haiku's row is on game `8ed07bfdc8d9`. No other model can join that release. Before the next model runs, either Haiku runs again on the game of the day (about 9.6M tokens: 8.2M plans, 1.4M probes), or the release starts over without it. Ask John first.
- Freeze the game before a release's first model runs, and run all nine before the next game change lands. Otherwise each change strands the rows already run.
- The tag `bench-v1` marks the last commit on game `7edc4d4c379a`. A model added to bench-v1 after the game moves on runs from a separate clone at that tag, not the main checkout, then `bench:results` on main writes its row. A provider the tag lacks gets its adapter on top, audited and aliased in `game-version.ts` as a no-op.
- A change to `dataPaths` or `entries` in `game-version.ts` gives every past commit a new fingerprint. `49316d2e` dropped `scene-probes.json`, so Haiku's commits now compute `9f82d2686f58`, not the `8ed07bfdc8d9` its row records. Its row cannot be rebuilt from its raw files, which is why `--details-only` exists. A stamp that already carries `gameVersion` keeps it. Change that list only between releases.

## Rules for fair scores

- At least 3 runs per plan and probe for every model. Show the spread, not one number.
- Every model gets the same suite, budget and effort.
- v1 publishes code checks only: plan outcomes, deaths that continued, dead-turn stalls (`deadContinues > 5`), repeated NPC lines, dead-NPC resurrections (`deadNpcViolations`), `expectWorld` assertions (declared on `kord-pushback` and `kord-ai`), probe rulings, errors, first-try schema passes, plus non-gating fault telemetry (`pcLineHijacks` and `stageDrops`, recorded on v1 without failing a plan until `bench-v2`). Headline and category scores use per-run pass rate while keeping every-time/flaky/always-wrong tallies and pips visible.
- Judge verdicts join a later version only when all hold:
  - `judge-labels.json` has enough failing rounds for every published question. Today against-notes catches 1 of 2 and invented-exit has 1 bad round, too few to publish.
  - The judge clears 80% on catches and passes for each question.
  - The labels are checked by a person, including rounds from non-Claude models, which fail in other ways. Today Claude writes the labels and a Claude model judges.
  - A judge from another model family agrees, so a Claude judge is not scoring Claude's rivals alone.
- Times are labeled as this machine's, not the provider's:
  - Claude and Antigravity run up to four CLI processes. Codex and Grok run one at a time.
  - Claude runs with prompt caching off.
  - Machine load shifts call times. The method page says so and shows each run's load row.

## Cost guards

- No images, figures or sets linked from our S3 bucket. Anything the bench shows is copied into its build, so traffic never bills egress.
- Keep the build small: text, one font, a few compressed images. No video at first.
- Each bench run has a live token cap, or a call cap where a provider reports no tokens.

## Phases

0. Harness readiness, above. Claude alone can verify it on one plan and a few probes with `--runs 1`, then one call per other provider.
1. The shell: `apps/bench`, the static export with the results table from one hand-made `results.json` of mock scores for the nine models, shaped by the real results schema and shown under a sample-data banner, in the site's own Ledger: its stylesheet, theme tokens, four fonts, paper textures and light and dark switch, shared through `@d20/ui/ledger`, with `LedgerBar` as the header (the die and "D20 Bench" in the display face). The textures are copied into `apps/bench/public`, so traffic never reaches S3. Deploys to a `*.pages.dev` address. Built 2026-12-01: `pnpm bench:dev` (port 3020), `bench:build`, `bench:deploy`. `@d20/bench` checks each suite's ids against the desktop's plans and probes in its test.
2. The results script, from real stamped output, for Haiku 5.5 first, then the other Claude models. Built 2026-12-01:
   - `pnpm --dir apps/desktop bench:run --model claude-haiku` plays the suite's plans as a sweep and its probes with `--suite bench-v1`, the bench's provider, model, medium effort and 3 runs, then writes the row. `--dry-run` prints the commands with zero calls. Fewer `--runs` makes a trial, written to `.logs/bench/trials/<suite>/results.json`.
   - `bench:results` (`apps/desktop/scripts/bench/results.ts`) reads the scorecard, each run's `summary.json` and the probe file into the model's row of `apps/bench/data/results.json`. It refuses missing or mixed stamps, another suite, model or effort, short runs, uncommitted changes to the game, and a game version other than the release's. `--price <file>` sets the list price. Each model's price file lives in `apps/desktop/scripts/bench/prices/<model id>.json`, read from Anthropic's or the provider's pricing page on the date it names. Haiku 5.5 costs more for prompts over 100,000 tokens. The bench's prompts run near 9,000, so its row uses the lower price.
   - `--suite bench-v1` works on `playtest:sweep`, `playtest`, `check:probe` and `eval:check`, and stamps runs with the suite. Playtest summaries record `taskMs`, each command's time, for the task median and p95.
   - A run stamps `gameVersion` and `gameDirty`, from the game's tracked files. Edits elsewhere, such as another session's post, leave a run clean. Runs stamped before game versions get theirs from their commit.
3. The other three providers, run on `bench-v1`.
4. The detail views, built 2026-12-02 (see Detail views), and the method page.
5. DNS cutover and launch.

## DNS

- D20 Bench lives at `d20bench.com`, chosen by John on 2026-12-02 in place of `bench.d20adventures.com`. Its metadata already names it.
- `d20adventures.com` DNS is on Vercel, and stays there. The bench's domain is apart from it, so bench traffic never touches the game site.
- `d20bench.com` is an apex domain, so Pages needs it on Cloudflare's nameservers. Phase 5: John adds the zone to Cloudflare, points the registrar's nameservers there, and adds `d20bench.com` as a custom domain in Pages.
- Deploys go to John's own Cloudflare account.
