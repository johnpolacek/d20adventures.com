# Eval reliability

Proposal, 2026-11-30. Not started. Drawn from Andy Peng's "Evals" post (pengandy.com/blog/2026/evals).

## Why

The GM answers differently each time it sees the same moment. Our evals mostly run each case once, so a pass can be luck.

A player meets the GM hundreds of times in one adventure. What matters is whether it gets a moment right every time, not once.

The post's example: a model passed 42% of tasks on one try. Over four tries it passed at least once on 72%, but every time on only 20%.

## What we have

- `check-probe.ts`: 213 practice probes (all on `readAction`; none yet for `road-to-kordavos`), each graded by code, each run once. No `--baseline` flag yet.
- `scene-probe.ts`: 8 probes (none for `covert-cargo` or `road-to-kordavos`), run one probe at a time for `--runs 3`. Already reports `offRuns` of `runs`, but a crashed run or judge error currently counts as on the rails.
- `scene-judge.ts`: Claude (on the floating CLI default model) judges each round for `invented-exit` and `against-notes`. No saved judge reports on disk yet, and nobody has checked the judge against human calls.
- `playtest-sweep.ts`: plans run twice, summed into a scorecard, with forecasts and baselines, but no per-run pass/fail rule.
- Holdout suites, `--blind`, usage gate and budgets.
- Effort hardcoded to `medium` in `apps/desktop/runtime/cli.mjs` (`efforts` baked into `claudeArgs` at import time).

The loop is sound. These steps close four gaps in it.

## 1. Count how often a probe holds

Add `--runs k` to `check-probe.ts`. Each probe runs k times and reports:

- **Every time**: passed all k runs.
- **At least once**: passed one or more runs.
- **Flaky**: passed some runs and failed others. Listed by id.
- **Always fail**: failed all k runs.

The summary line becomes `186 of 213 every time, 201 at least once, 15 flaky`.

Details to wire cleanly:

- Keep `pass: passes === runs` on each `--out` entry so `--failed prev.json` automatically reruns both always-fail and flaky probes.
- Multiply `usageGate` call and token projections by `runs`.
- Add `--baseline` to `check-probe.ts` so forecasts grade relative rules like `--expect "everyTime>=baseline,alwaysFail==0"`, and report the same aggregate counts in `--blind` output without leaking probe ids.
- Add an optional `--fail-fast` flag that stops a probe on its first failing run when only `everyTime` is needed, saving tokens on gating runs.
- In `scene-probe.ts`: fix `offRun` so crashed runs and judge errors count as off/failed rather than clean, and report clean runs clearly (plus multi-probe aggregation if needed).
- In `playtest-sweep.ts`: define a per-run pass predicate (expected ending—handling `until` plans as well as `"completed"`—with zero `errors` and zero `repeats`) and report per-plan **every time**, **at least once**, and **flaky** counts on the scorecard.

Default stays `--runs 1`, so nothing costs more until asked. A GM prompt change is judged on `--runs 3` over the probes it touches; `--runs 4` or `5` is reserved for rare baseline, model, or effort comparisons on a smaller subset.

Cost: up to k times the probe spend. Use `--only` or `--match` with `--budget`.

## 2. Turn real failures into probes

Today probes come from bugs we noticed. Read a random sample first, so the common failures surface, not only the loud ones—and do this before judge validation so human-found failures feed Step 3 without judge selection bias.

- Take 60 rounds from recent saves on the current GM (not mixed across older pre-fix sweeps), stratified evenly across the four Myr adventures (15 each, covering exploration, combat, and social scenes).
- Write one free note per round on what went wrong, if anything.
- Group the notes into 5 to 8 named failures, each with a count.
- Each failure gets a check: a code check in `check-probes.json` (for `readAction`) or a playtest assertion where code can tell; a judge question only where it cannot. Failures in roll-result narration, NPC turns, or round-end updates that `check-probe.ts` does not cover get either a playtest assertion or a small targeted probe harness.
- Note that local saves today are scripted playtests; repeat on a fresh sample after each large GM change, and again once real human playthrough saves are available.

Patterns stay off the player's and model's words in game logic, per `AGENTS.md`. Checks should read schema fields and story beats rather than brittle prose patterns.

Cost: mostly reading time. No model calls until the new probes run.

## 3. Check the scene judge

A judge that passes everything looks 95% accurate when 5 rounds in 100 are bad, yet catches none. Accuracy is the wrong number—and sampling "any the judge flagged" creates ascertainment bias that inflates fail-recall while hiding false passes.

- Build an ~80–100 round labeled set (aiming for ~40–50 Pass and ~40–50 Fail across `invented-exit` and `against-notes`). Source candidate failures independently of the judge: human-spotted failures from Step 2, `scene-probes.json` runs (which intentionally push on exits and notes), and playtest runs with repeats/errors, mixed with random recent rounds.
- John labels each round **blind** (judge verdict and findings hidden) on a small page showing the round script, scene round number, encounter notes, and pass/fail buttons for `invented-exit` and `against-notes`.
- Split the labels into **train (~10–15 clear examples for few-shot prompt examples) / dev (~40 for iteration) / test (~40 held back for one final measurement)** so prompt tuning never leaks into the test score. Keep them in `apps/desktop/scripts/judge-labels.json` (and validate its references in `eval:check`).
- Pin the judge model and effort in `judge-labels.json` metadata (do not rely on the floating CLI default) and sample only recent saves so current `loadPack` notes match what was played.
- Report TPR (of human-good rounds, how many the judge passed) and TNR (of human-bad rounds, how many the judge caught), broken down by `invented-exit` vs `against-notes`.
- After blind labeling, inspect disagreements on the dev split to tighten the judge prompt (and fix any rubric ambiguity). Require TPR and TNR >= 80% (target 90%) on dev, then measure once on held-out test before trusting judge output.

Cost: ~2 hours of labeling, plus ~80–100 initial judge calls and dev reruns.

## 4. Treat effort as a setting to test

The post saw scores move nine points between two effort levels of the same model. We have not measured this for the GM—and in an interactive game, effort affects turn latency as much as token quota.

Prerequisite plumbing:

- Thread an optional `effort` parameter through `ClaudeSession`, `CodexSession`, `createSession`, and `localLlm` (replacing the import-time hardcoded `--effort` in `apps/desktop/runtime/cli.mjs`), and add `--effort` to `check-probe.ts`, `scene-probe.ts`, and `playtest-sweep.ts`.
- Record `model` and `effort` in `D20_GM_TRACE` lines (`apps/desktop/runtime/llm.ts`), and include per-run token totals and latency (median/p95 ms) in `check-probe --out` so runs at different efforts do not muddy shared trace projections.

Experiment:

- Run a stratified subset of 40–60 diverse/hard probes at `--runs 3` across two effort levels (e.g. `low` vs `medium`, or `medium` vs `high`) first; only run all 213 probes (~1,278 calls at 2 × 3) if the gap is close.
- Compare **every-time pass rate**, **tokens spent**, and **median/p95 latency**.
- Because `check-probe.ts` only exercises `readAction`, verify any winning effort change on a small `scene-probe` or `playtest:sweep` slice before changing the global default (and consider separate effort levels for rule-ruling calls vs narration calls if they diverge).

Cost: ~240–360 calls for the initial subset comparison (up to ~1,278 for a full 213-probe run). Size through the usage gate first.

## Order

1. Repeat runs in `check-probe.ts`, crash fix in `scene-probe.ts`, per-run pass rule in `playtest-sweep.ts`.
2. Failure sample across all four Myr adventures and new checks.
3. Judge labels (seeded with unbiased failures from step 2) and judge calibration.
4. Effort plumbing and comparison (accuracy, tokens, and latency).

## Decisions

- **`--runs 3` vs `4`:** Use `--runs 3` for routine GM prompt checks on touched probes; reserve `--runs 4` or `5` for rare baseline, model, or effort comparisons on smaller subsets.
- **Gating vs advice:** Soft regression gate, not a hard `everyTime == total` commit block (at 95% per-run reliability, 20 touched probes still have a ~95% chance of at least one 1-of-3 flake). Gate on `alwaysFail == 0` and `everyTime >= baseline` on touched probes, with newly flaky probes flagged for review.
- **Who labels judge rounds:** John alone for ground-truth labels (no Claude voting on disagreements, to avoid same-family bias). Inspect John-vs-judge disagreements only *after* blind labeling to catch rubric ambiguities or misread notes.
