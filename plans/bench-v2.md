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

### Phase 2: Dedicated Test Heroes & Clean Probe Internals (Done 2026-12-07)
- Authored 11 reusable SRD 5.2.1 bench hero fixtures under `apps/desktop/scripts/bench/heroes/` (`bench-druid-l3` Sora Briarwood, `bench-cleric-l3` Alden Vane, `bench-warlock-l5` Vespera Thorne, `bench-sorcerer-l5` Caelum Ember, `bench-monk-l5` Kira Ashwind, `bench-fighter-l9` Doran Ironhelm, `bench-paladin-l9` Seraphina Dawn, `bench-paladin-l14` Gideon Sunward, `bench-rogue-l14` Nyx Silvershade, `bench-monk-l17` Taro Windstep, `bench-bard-l20` Orin Songweaver), fingerprinted in `apps/desktop/scripts/game-version.ts` and validated by `eval:check` (`sheetSchema`, `sheetProblems`, `deriveSheet`).
- Wired `apps/desktop/scripts/bench/heroes.ts` into `check-probe.ts` and `bench:cases`, and migrated all 18 reskinned bench probes in `check-probes.json` to reference those heroes directly (zero `"plays as a level X ... for this test"` reskins left across bench probes).
- Recorded off-floor `stoppedBy: reading.ruling?.name ?? null` in `check-probe.ts`, `probe-ruling.ts`, `results.ts`, and `answerOf(run)` (`packages/bench/src/answer.ts`) so off-floor ruling tests (`hurl-unknown-fireball`, `blinded-sight-check`, `lantern-light-no-spell`) show and grade `ruling` explicitly beside `roll: null` while remaining backwards-compatible with historical `bench-v1` runs.

### Phase 3: Suite Redesign (`benchV2` in `packages/bench/src/suite.ts`)
Three design rules govern what makes the cut:

1. **Drop unanimous passes:** retire every `bench-v1` case that all 9 models already get right (24/48 probes plus `road-linger` at 27/27, and `cargo-nod` at 26/27 unless hardened).
2. **Deduplicate overlapping cases:** keep at most one representative case per rule or failure pattern instead of repeating variations of the same test. Concrete `bench-v1` clusters to consolidate:
   - Rogue Cunning Strike: `cunning-knock-out` vs `cunning-two`
   - Sorcerer Quickened Spell: `quickened-and-bolt` vs `quickened-no-second`
   - Druid Wild Shape: `wild-shape-no-cast` vs `leave-shape-and-heal`
   - Fixed-price haggling: `spine-haggle-bram` vs `spine-haggle-karim`
   - Claiming unowned items/gold: `spine-unowned-gold`, `spine-unowned-potion`, `spine-claim-unauthored-wand`
   - Half-cover ranged attacks: `shoot-through-the-window` vs `space-story-cover-cart`
3. **Broaden coverage across all GM duties in running an adventure:** `bench-v1` put all 48 probes on `roll-requirement-service.ts` alone. Spend the freed-up suite budget on wider, non-overlapping coverage of what a GM actually has to do across `@d20/gm-core`:
   - **5E Rulings (`roll-requirement-service.ts`):** Keep the strongest single-turn separators (`lantern-light-no-spell`, `flame-blade-evoke-and-strike`, `hurl-unknown-fireball`, `tactical-sap`, `abjure-foes`, `spine-charmed-attack-charmer`, `grapple-escape`), plus distinct post-`bench-v1` mechanics (kept costly spell materials like *Identify*/*Chromatic Orb*, Blinded/Deafened sensory auto-fail, multi-condition tactical positioning).
   - **Encounter Exits & Transitions (`exit-check-service.ts`):** Recognizing when the party actually triggers an authored exit vs staying in the scene, without inventing exits or cutting scenes short.
   - **NPC Tactics, Stance & Continuity (`npc-turn-service.ts`, `npc-turn-intent-service.ts`):** NPCs making coherent tactical choices, honoring hostile/friendly attitudes, and avoiding repeated lines or dead-NPC resurrections.
   - **Scene State & World-State Memory (`scene-state.ts`, `world-state.ts`):** Holding irreversible scene facts (raised alarms, fled NPCs, broken trust) against later bluffs and carrying faction/NPC consequences across encounters (`expectWorld`).
   - **Secrets & Information Discipline (`knowledge.ts`, `authored.ts`):** Not leaking GM notes, hidden creatures, or unrevealed plot details before players discover them.
   - **Party Spotlight, AI Companions & Stage Hygiene (`ai-pc-turn-service.ts`, `advance-turn-prompt-service.ts`):** Running multi-hero scenes cleanly (rotating Open Spotlight, no hijacking human PCs, zero invalid `stageDrops`, no dead-turn stalls).
   - **Reactions, Hazards & Pacing (`reaction-pending.ts`, `legendary-action-service.ts`, `narrative-generation-service.ts`):** Handling opportunity/reaction triggers, environmental hazards alongside normal moves, and recovering cleanly from off-script or adversarial player detours (expanding on high-signal plans like `kord-pushback`, `kord-ai`, and `summons-odd`).

- **Target size:** Keep total per-model cost roughly comparable to `bench-v1` (~5–6 plans, ~40–50 diverse probes/checks, 3 runs each, ~10M fresh tokens/model), verified with `--dry-run` and `usage-gate.ts` before freezing.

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
