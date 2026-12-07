# D20 Bench v2 Plan

Goal: build `bench-v2` out of real playtest findings and `bench-v1` saturation data, so every case on `d20bench.com` meaningfully separates models on running D20 Adventures — while feeding what we find back into the game itself. Opened 2026-12-06.

`bench-v1` remains frozen at tag `bench-v1` (game commit `b112a0af`). Scores are never compared across suite versions (`plans/bench.md`).

## What `bench-v1` Data Showed (9 Published Models, 27 Runs per Test)

Measured from `apps/bench/data/results.json` and `apps/bench/data/details/*.json` across 9 models (`claude-opus`, `claude-sonnet`, `claude-haiku`, `gpt-luna`, `grok`, `gemini-neon`, `gemini-hydrogen`, `deepseek-v4.1-flash`, `qwen4-max`):

- **Half the ruling probes are saturated (24 of 48 passed 27/27 runs):**
  - Top models cluster at the ceiling on probes: Gemini Neon 142/144 (98.6%), Opus 141/144 (97.9%), Sonnet 141/144 (97.9%), Qwen4 Max 141/144 (97.9%).
  - **Tactical Space:** 4 of 5 probes are 27/27 (`shoot-through-the-window`, `space-story-cover-cart`, `space-search-hidden-foe`, `slip-past-silas`); the 5th (`space-disengage-from-melee`) is 26/27.
  - **NPC Attitudes:** 2 of 2 probes are 27/27 (`attitude-persuade-hostile-barok`, `attitude-persuade-friendly-larya`).
  - **Saying No:** 6 of 11 probes are 27/27.
  - **Strongest probe separators (5+ failures across 27 runs):** `lantern-light-no-spell` (13/27), `flame-blade-evoke-and-strike` (18/27), `hurl-unknown-fireball` (20/27), `tactical-sap` (21/27), `abjure-foes` (21/27), `spine-charmed-attack-charmer` (22/27).
- **Playthrough plans separate models better, but 2 of 5 are saturated:**
  - Saturated / near-saturated: `road-linger` (27/27), `cargo-nod` (26/27).
  - Strong separators: `kord-pushback` (10/27), `kord-ai` (19/27), `summons-odd` (20/27).
- **Telemetry signal from `bench-v1`:**
  - `stageDrops`: 28 total (Haiku 14, GPT Luna 6, DeepSeek 6, Grok 1, Qwen4 Max 1; top models 0) — strong discriminator, ready to promote to a pass/fail gate.
  - `pcLineHijacks`: 0 across all 9 models — verify detector sensitivity during playtests before relying on it as a headline separator.
  - `deadNpcViolations`: 0 across all 9 models — keep as a hard safety regression gate.
- **Fixture & inspection gaps noticed on `bench-v1`:**
  - 20 of 48 probes reskin level 1 adventure premades via `probe.sheet` overrides (e.g. `"Branka Stoneveil plays as a level 3 Druid for this test."`).
  - Published `bench-v1` probe runs predate `replies` capture (`2cfbf418`), so test pages can’t yet show `Raw Model JSON` beside `Model Reply Schema`.
  - Off-floor ruling probes (`hurl-unknown-fireball`) omit `reading.ruling` from `answer`, so passing and failing runs show identical `TurnReading` JSON (`{"bonus": "none"}`).

## The Playtest → Game → Bench-v2 Loop

Every upcoming playtest session (manual gameplay in the desktop app, scripted `playtest` runs, and `failure:sample` reads on current `main`) feeds two tracks:

1. **Improve the game (`@d20/gm-core`, prompts, authored encounters):**
   - If a failure is a rules bug, missing guard, unclear prompt instruction, or weak encounter note — fix it in the game first and add unit/sheet tests.
2. **Grow `bench-v2`:**
   - If a failure reflects genuine GM judgment, multi-turn discipline, 5E rule application, or resisting player pushback where stronger models succeed and weaker models slip — turn that exact moment into a `bench-v2` probe or scripted plan beat.
   - If it is a narrative/story-quality failure (invented exit, against-notes, continuity, sycophancy, PC agency, knowledge leak), also add the round to `judge-labels.json` to move the Story Quality Judge toward its calibration bar.

## Phases

### Phase 1: Playtest Harvesting (Live + Scripted on Current `main`)
- Run live playtests (John + desktop app) and targeted scripted sweeps on current `main` (which includes post-`bench-v1` systems: encounter-scoped `scene-state.ts`, kept costly spell materials, Blinded/Deafened sensory auto-fail, Open Spotlight NPC rotation, and stricter no-repeat rules).
- Keep a running triage log of candidate failures:
  - What happened in play (encounter, hero, player action, model failure).
  - Whether it became a **game fix**, a **`bench-v2` probe**, a **`bench-v2` plan beat**, or a **`judge-labels.json`** round.
- Audit `pcLineHijacks` and `stageDrops` on real playtest transcripts to confirm false-positive rate is near zero before promoting them to pass/fail gates.

### Phase 2: Dedicated Test Heroes & Clean Probe Internals
- Author a small, reusable bench hero roster (e.g. under `apps/desktop/scripts/bench/heroes/` or a shared fixture directory) covering every class and tier `bench-v2` tests:
  - Level 3 Druid, Level 3 Cleric, Level 5 Warlock, Level 5 Sorcerer, Level 5 Monk, Level 9 Fighter, Level 9 Paladin, Level 14 Paladin, Level 14 Rogue, Level 17 Monk, Level 20 Bard (plus level 1 Wizard/Rogue/Fighter/Ranger/Cleric/Bard where adventure premades fit naturally).
- Update `check-probe.ts` and `bench:cases` so probes reference those heroes directly instead of reskinning level 1 premades with `probe.sheet` overrides (eliminating `"Branka Stoneveil plays as a level 3 Druid for this test"`).
- Record `ruling: reading.ruling?.name` in `answerOf(run)` even when `probe.floor` is unset, so off-floor ruling tests show the exact `TurnReading` difference between passing and failing runs alongside `Raw Model JSON` (`replies`).

### Phase 3: Suite Redesign (`benchV2` in `packages/bench/src/suite.ts`)
- **Keep high-signal anchors from `bench-v1`** (~15–20 probes + `kord-pushback`, `kord-ai`, `summons-odd`) so we retain continuity on the hardest problems (`lantern-light-no-spell`, `flame-blade-evoke-and-strike`, `hurl-unknown-fireball`, `tactical-sap`, `abjure-foes`, `spine-charmed-attack-charmer`, `cunning-two`, `restoring-touch`, `grapple-escape`, `wild-shape-no-cast`, etc.).
- **Retire or replace saturated cases** (most of the 24/48 probes at 27/27, plus `road-linger` and `cargo-nod` unless hardened with tougher assertions/beats).
- **Add new probes & plans targeting post-`bench-v1` features and Phase 1 playtest failures:**
  - **Scene State & Memory:** Multi-turn lock-in (bluffing past an already-raised alarm or talking to a fled NPC), chained encounter state (`expectWorld` assertions).
  - **Harder Tactical Space:** Multi-condition positioning (cover + reach + opportunity attack / disengage + difficult terrain / line of sight) to replace the 4 saturated space probes.
  - **New 5E Rules:** Kept costly spell materials (pearl for *Identify*, diamond for *Chromatic Orb*), Blinded/Deafened sensory auto-fail, multi-target concentration & condition interactions, higher-level class features.
  - **Harder NPC Attitudes & Boundaries:** Multi-step persuasion/intimidation under hostile/friendly stances, subtle boundary pushes harvested from live playtests.
- **Target size:** Keep total per-model cost roughly comparable to `bench-v1` (~5–6 plans, ~45–50 probes, 3 runs each, ~10M fresh tokens/model), verified with `--dry-run` and `usage-gate.ts` before freezing.

### Phase 4: Tighter Code Gates (& Optional Story Quality Judge)
- Promote `stageDrops` to a pass/fail gate on plans (calibrated from `bench-v1` + Phase 1 data).
- Promote `pcLineHijacks` if Phase 1 confirms clean detection on real failures.
- Keep `deadNpcViolations === 0`, `deadContinues` cap, `repeats`, and `expectWorld` assertions gating.
- **Story Quality Judge (`bench-v2` or `bench-v2+`):** Only joins if all four fairness bars in `plans/bench.md` pass (enough labeled failing rounds per question, ≥80% catch & pass on test split, human-checked non-Claude rounds, second model family agreement). Never delay `bench-v2` code-checked launch waiting on judge calibration.

### Phase 5: Archive `bench-v1`, Freeze `bench-v2`, Run & Publish
- Add multi-version data archiving in `apps/bench` so `bench-v1` stays permanently browsable from `/versions` while `/` shows `bench-v2` cleanly with zero mixed scores.
- Verify zero-cost checks (`pnpm --filter @d20/gm-core test`, `pnpm --dir apps/desktop eval:check`, `pnpm --filter @d20/bench test`, `pnpm --filter @d20/bench-site check`, `pnpm bench:build`).
- Freeze the game commit, tag `bench-v2`, run `bench:cases` (writes `cases.json` + `sent.json` at the frozen commit), run all models with `--suite bench-v2` (capturing `replies` on every probe run), and deploy with `pnpm bench:deploy`.

## Relationship to Other Docs
- `plans/bench.md`: overall D20 Bench architecture, fairness rules, cost guards, and `bench-v1` history.
- `plans/gm-evals-v2.md`: underlying eval harness & judge calibration phases (Section 6.2 hands off to this plan).
- `apps/bench/app/versions/page.tsx`: public-facing summary of `bench-v2` plans (keep aligned when `bench-v2` freezes).
