# Contributing to D20 Adventures

For features, gameplay changes, and larger improvements, please open a PR with a short proposal README instead of a code change. This codebase moves quickly and most features touch the rules engine, prompts, evals, and UI together, so reviewing a short proposal first saves everyone time and lets us build it cleanly against current `main`.

For small bugs, typos, doc fixes, and tiny focused tweaks, a direct code PR is great. Outside PRs get an automated pre-review before a maintainer reads them.

## Feature & Improvement PRs (Proposal README)

Add your proposal at `proposals/<slug>/README.md` (for example, `proposals/camp-rest-events/README.md`). You can include screenshots or sketches in the same folder if they help.

Keep it short (about a page or less). A good starting format:

```markdown
# <Short Title>

## Problem
What is broken, missing, or awkward in play right now. Link to the relevant files or an adventure moment if helpful.

## Proposed Change
What should happen instead, from the player's, host's, or author's point of view. Concrete examples or a short turn walkthrough beat a long spec.

## Open Questions
Tradeoffs, edge cases, or design choices we should decide before building.
```

We will review and discuss it directly on the PR. Once the shape looks good, it gets implemented against `main` with the repo's rules tests and evals.

### Agent Prompt

Paste this into Claude Code, Codex, or another coding agent to draft a proposal PR:

```text
Read README.md, AGENTS.md, and CONTRIBUTING.md in https://github.com/johnpolacek/d20adventures.com. Inspect the relevant parts of the codebase for my idea: <describe your idea here>. Draft a concise proposal at proposals/<slug>/README.md using the three-section format in CONTRIBUTING.md (Problem, Proposed Change, Open Questions). Do not write implementation code. Keep it short, grounded in the real files and constraints you found, and ready to open as a pull request.
```

## Small Bugs & Tiny Tweaks

Direct code PRs are welcome for clear, self-contained fixes (bug fixes, typos, doc updates, small UI or rules tweaks).

1. Read [AGENTS.md](AGENTS.md) before changing code (especially keeping game logic in `packages/gm-core` and avoiding regex parsing of player or LLM prose).
2. Keep the diff small and focused on one fix.
3. Run the checks that match what you touched:

```sh
pnpm typecheck
pnpm test:gm-core
pnpm --filter @d20/gm-core test
pnpm --filter @d20/desktop test
pnpm test:srd
```

## D20 Bench

[D20 Bench](apps/bench) lives in this repository with a few extra rules so published scores stay independent and comparable:

- **No self-reported scores.** Do not open PRs editing `apps/bench/data/results.json` or `apps/bench/data/details/*.json`. Every model is run by the maintainer on the same frozen `gameVersion`.
- **The active suite stays locked.** Do not change active `bench-v1` probes, playthroughs, or scoring rules mid-release. If an active test has a real 5E rules bug, report it; new ruling tests, prompt-fairness critiques, and new model requests should be proposal PRs for the next suite version.
- **Direct PRs welcome for Bench:** public list price corrections in `apps/desktop/scripts/bench/prices/*.json` (with a link to the provider's official pricing page) and small UI, chart, or copy fixes in `apps/bench/`.
- **Do not touch `holdout/`.** Keep `apps/desktop/scripts/holdout/` unread and untouched so it remains a clean overfitting check.

## License

- **Code and proposals** contributed to this repository are licensed under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`).
- **Realm of Myr content and assets** under `content/settings/realm-of-myr` are All Rights Reserved ([license](content/settings/realm-of-myr/LICENSE)) and are not covered by AGPL-3.0.
