# D20 Bench

Goal: `bench.d20adventures.com`, a static site that compares how well each model runs D20 as its game master, scored by our own evals. Opened 2026-12-01.

## Owner decisions, 2026-12-01

- A static compiled site. Visitors never trigger a model call, a server function or a database read.
- Hosted on Cloudflare Pages, apart from the game site.
  - The site is on Vercel Hobby, which pauses a project over its limits. A viral bench must not take the game offline.
  - Pages has no bandwidth charge, so a spike costs nothing.
- Framed as "how well each model runs D20", not "which model is smartest". GM prompts were tuned on Claude.

## Stack

- Built with UI SDK (`@ui-sdk/react`, https://ui-sdk.dev), as `packages/ui` is. Read its `docs` folder, `server-rendering.md` first.
- `apps/bench` is a Next.js app with `output: "export"`, added to `pnpm-workspace.yaml`. The build is plain files in `apps/bench/out`.
- Pages are Server Components, so most of the site ships no script. UI SDK parts render their HTML and ARIA on the build, and hydrate only where a visitor interacts: tabs between models, a sortable table, a replay viewer.
- It may import `@d20/ui`, which imports nothing from the site. It imports nothing from the site, Clerk or Convex itself.
- No route handlers, server actions, middleware or `next/image`. A static export refuses them, which keeps the bench serverless by construction.

## How a result gets published

1. Run the evals locally, per provider and model. Sweeps and probes already take `--provider` and `--model` (`claude`, `codex`, `antigravity`, `grok`).
2. A script reads the sweep scorecards and probe results and writes one small `results.json` per bench run, with the date, provider, model, effort, run count and scores.
3. Commit the results. Build the static site from them.
4. Deploy the build to Cloudflare Pages.

## What the site shows

- One table: model, effort, plans right every time, flaky, always wrong, check probes passed, time and tokens per scene.
- A method page: what each check asks, which judge, how many runs, what the judge's catch and pass rates are.
- A few replays per model, as static transcripts, so people see the gap and not just numbers.

## Rules for fair scores

- At least 3 runs per plan and probe for every model. Show the spread, not one number.
- Publish only judge questions the judge scores at 80% or more on catches and passes (`judge:labels score`).
- Lead with code checks. Judge verdicts come second.
- Holdout cases stay private. Publish scores and chosen sample transcripts only.
- Every model gets the same plans, probes, budget and effort.

## Cost guards

- No images, figures or sets linked from our S3 bucket. Anything the bench shows is copied into its build, so traffic never bills egress.
- Keep the build small: text, one font, a few compressed images. No video at first.
- Each bench run has a token budget per model (`--budget`), printed before it runs.

## Phases

1. The shell: `apps/bench`, the static export with the results table from one hand-made `results.json`. Deploys to a `*.pages.dev` address.
2. The results script, from real sweep and probe output, for Claude alone.
3. The other three providers, run on the same plans and probes.
4. `bench.d20adventures.com` pointed at Pages by a CNAME record. Launch.
5. Replays and the method page.

## Open questions

- A judge from another model family beside the Claude judge, so a Claude judge is not scoring Claude's rivals alone. Needs its own labels check before its verdicts count.
- Deploys go to John’s own Cloudflare account, which he already has. The first deploy needs `wrangler login` run by John.

## DNS

- `d20adventures.com` DNS is on Vercel, and stays there.
- Pages serves a subdomain on outside DNS. Only an apex domain needs Cloudflare's nameservers.
- Phase 4 is one record: `vercel dns add d20adventures.com bench CNAME <project>.pages.dev`, after adding `bench.d20adventures.com` as a custom domain in Pages.
- A DNS record touches no Vercel project, so bench traffic never counts against the game site.
