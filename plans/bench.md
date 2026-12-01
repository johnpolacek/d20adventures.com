# D20 Bench

Goal: `bench.d20adventures.com`, a static site that compares how well each model runs D20 as its game master, scored by our own evals. Opened 2026-12-01.

## Owner decisions, 2026-12-01

- A static compiled site. Visitors never trigger a model call, a server function or a database read.
- Hosted on Cloudflare Pages, apart from the game site.
  - The site is on Vercel Hobby, which pauses a project over its limits. A viral bench must not take the game offline.
  - Pages has no bandwidth charge, so a spike costs nothing.
- Framed as "how well each model runs D20", not "which model is smartest". GM prompts were tuned on Claude.
- Built with UI SDK.
- v1 publishes code checks only. Judge verdicts wait (see Rules for fair scores).

## Stack

- Built with UI SDK (`@ui-sdk/react`, https://ui-sdk.dev), as `packages/ui` is. Read its `docs` folder, `server-rendering.md` first.
- `apps/bench` is a Next.js app with `output: "export"`, added to `pnpm-workspace.yaml`. The build is plain files in `apps/bench/out`.
- Pages are Server Components, so most of the site ships no script. UI SDK parts render their HTML and ARIA on the build, and hydrate only where a visitor interacts: tabs between models, a sortable table, a replay viewer.
- It may import `@d20/ui`, which imports nothing from the site. It imports nothing from the site, Clerk or Convex itself.
- No route handlers, server actions, middleware or `next/image`. A static export refuses them, which keeps the bench serverless by construction.
- The bench wears Ledger. Ledger's styles live in the site today (`app/updates/updates.css`, classes `up-`), which the bench must not import.
  - Move the shared Ledger tokens and classes into `@d20/ui` as a stylesheet both import. The site keeps working from the moved file. Read `packages/ui/AGENTS.md` first.
- `apps/bench` has its own `tsconfig.json`. Add `apps/bench` to the root `tsconfig.json` `exclude`, so `pnpm typecheck` does not check it with the site's Next plugin. Give the bench its own `check` script, as `@d20/desktop` has.
- Fonts are self-hosted in the build. Nothing loads from the game site or its bucket.

## Phase 0: harness readiness

The evals must say exactly what ran before their numbers are published.

- `playtest.ts` does not list `--effort` among its valued flags, so `--effort low` also reads `low` as a plan name. Add it to `valued`.
- `--model` and `--effort` reach every provider: `claude`, `codex`, `antigravity` and `grok`. Where a CLI cannot set one, the run says so instead of ignoring it.
- Token usage is read from every provider that reports it. Where a CLI does not, the scorecard records `null` and the site shows "-", never zero.
- Every `scorecard.json` and probe `--out` file is stamped with `provider`, `resolvedModel` (what the CLI says it ran, not what was asked), `effort`, `cliVersion`, `gitSha`, `suite` and total tokens in and out.

## The bench suite

- A fixed, named list of plans and probes: `bench-v1`, kept in `apps/desktop/scripts/bench-suite.json`.
- Every published number names its suite version. A change to the list or to a probe makes `bench-v2`, and old scores are never compared across versions.
- Sized to a budget before it is chosen: 3 runs × 4 providers of the full list must fit John's usage over a few days.
  - Two full sweeps and two full probe runs once used up the whole Claude window. Pick a small list: a few plans that cover combat, exploration and checks, and the probes that test rulings.
  - `--dry-run` and the usage gate print the projected tokens per provider first. John agrees before any provider runs.
- From the practice suite only. Holdouts stay private and unpublished.

## How a result gets published

1. Run `bench-v1` locally, per provider and model, 3 runs each, with `--budget` set.
2. A script reads the stamped scorecards and probe results and writes one small `results.json` per bench run: date, suite version, and each model's stamps and scores.
3. Commit the results. Build the static site from them.
4. John deploys with `pnpm bench:deploy` (`wrangler pages deploy apps/bench/out`).
   - Deploys are manual, not on push. Many sessions push to `main`, and a bench run is the only thing that should change the page.
   - The first deploy needs `wrangler login`, run by John with `!`.

## What the site shows

- One table: model, effort, plans right every time, flaky, always wrong, check probes passed, time and tokens per scene.
- A method page: the suite and its version, what each plan and probe checks, how many runs, the stamps of each run.
- A few replays per model, as static transcripts, so people see the gap and not just numbers.

## Rules for fair scores

- At least 3 runs per plan and probe for every model. Show the spread, not one number.
- Every model gets the same suite, budget and effort.
- Holdout cases stay private. Publish scores and chosen sample transcripts only.
- v1 publishes code checks only: plan outcomes, deaths that continued, repeated lines, probe rulings.
- Judge verdicts join a later version only when both hold:
  - `judge-labels.json` has enough failing rounds for every published question.
  - The judge clears 80% on catches and passes for each question, checked against a judge from another model family as well, so a Claude judge is not scoring Claude's rivals alone.

## Cost guards

- No images, figures or sets linked from our S3 bucket. Anything the bench shows is copied into its build, so traffic never bills egress.
- Keep the build small: text, one font, a few compressed images. No video at first.
- Each bench run has a token budget per model (`--budget`), printed before it runs.

## Phases

0. Harness readiness, above. Claude alone can verify it on one plan and a few probes with `--runs 1`.
1. The shell: `apps/bench`, the static export with the results table from one hand-made `results.json`, wearing Ledger from `@d20/ui`. Deploys to a `*.pages.dev` address.
2. `bench-v1` chosen and sized, and the results script, from real stamped output, for Claude alone.
3. The other three providers, run on `bench-v1`.
4. The method page and sample replays.
5. DNS cutover and launch.

## DNS

- `d20adventures.com` DNS is on Vercel, and stays there.
- Pages serves a subdomain on outside DNS. Only an apex domain needs Cloudflare's nameservers.
- Phase 5 is one record: `vercel dns add d20adventures.com bench CNAME <project>.pages.dev`, after adding `bench.d20adventures.com` as a custom domain in Pages. John runs both.
- A DNS record touches no Vercel project, so bench traffic never counts against the game site.
- Deploys go to John's own Cloudflare account.
