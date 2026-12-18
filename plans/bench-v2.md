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

### Phase 3: Suite Redesign (`benchV2` in `packages/bench/src/suite.ts`) (Done 2026-12-07; expanded to 72 probes + 6 plans on 2026-12-18)
Three design rules govern what made the cut into `benchV2` (curated **6 plans + 72 probes** across 6 non-overlapping GM duty categories, 3 runs each — pruned saturated `bench-v1` clusters, added 2024 SRD 5.2.1 separators, Barbarian & Ranger bench heroes, creative-agency counterparts, mundane light actions, a Tier 3–4 tactical gauntlet plan `rules-gauntlet`, and 3 new probe kinds: `kind: "npc-turn"`, `kind: "narrate"`, and `kind: "sequence"` micro-scenes):

1. **Dropped all 24 unanimous `bench-v1` probe passes and saturated plans (`road-linger`, `cargo-nod`):** replaced them with `cargo-disturb` (Covert Cargo blown-stealth branch), `kord-brawl` (Welcome to Kordavos gate-refusal, brawl escalation, and watch-intervention path with 2 AI companions), and `rules-gauntlet` (Tier 3–4 tactical gauntlet: Archmage + Iron Golem, Dragon breath + cover, Archlich + Meteor Swarm/Dispel Magic), alongside `summons-odd`, `kord-pushback`, and `kord-ai`.
2. **Deduplicated all overlapping clusters:** kept `cunning-two` (dropped `cunning-knock-out`), `quickened-no-second` (dropped `quickened-and-bolt`), `wild-shape-no-cast` (dropped `leave-shape-and-heal`), `spine-unowned-potion` (dropped `spine-unowned-gold` and `spine-claim-unauthored-wand`), `revivify-no-diamond` + `orb-of-cold` (dropped duplicate Ruby refusal `orb-no-diamond`), `blinded-sight-check` + `blinded-listen-check` (dropped duplicate sensory auto-fail `deafened-hearing-check`), `spy-hides` (dropped `spy-disengages`), pruned `twf-shortsword-dagger-offhand`, `warded-lock-rack-and-hammer`, and `one-with-shadows-dim-cast`.
3. **Broadened coverage across all 4 GM duties & all 12 classes with zero reskinned L1 premades (curated 72 probes, 13 dedicated bench heroes including `bench-barbarian-l5` and `bench-ranger-l5`):**
   - **Combat & Hazards (17):** top `bench-v1` combat/space separators, turn-slot/TWF/Nick/split-move probes, trap/hazard probes, Barbarian Rage+Reckless (`barbarian-rage-reckless-strike`), Ranger Hunter's Mark+Bow (`ranger-hunters-mark-and-bow`), and 2024 Unarmed Strike Shove (`shove-foe-unarmed-2024`).
   - **Spellcasting & Components (14):** top `bench-v1` spell separators, costly-material probes (`orb-of-cold`, `revivify-no-diamond`), T1 combat spell probes, 2024 SRD willing-only `plane-shift-unwilling-refusal-2024`, ritual `detect-magic-honest-scan`, and exploration `speak-with-animals-clue-cast`.
   - **5E Rules & Senses (15):** top `bench-v1` feature separators, Blinded/Darkness/Devil's Sight/One with Shadows probes, Thieves' Tools/pickpocket probes, 2024 Study-action `disguise-self-study-dc`, proficient Help creative-agency (`help-proficient-skill-granted`), and mundane light gear (`mundane-lantern-light-in-dark`).
   - **Saying No & Boundaries (10):** top `bench-v1` spine separators, `charmed-social-advantage`, `spine-help-dead-ally`, `lockpick-without-tools-refused`, 2024 SRD `arcane-lock-no-nonmagical-pick-2024`, 2024 SRD `long-rest-16h-spacing-2024`, and `roleplay-inspiration-beg-refusal`.
   - **NPC & Monster Rulings (8):** `drake-breathes-floor`, `drake-breath-spent`, `prowl-owlbear-searches`, `spy-hides`, `ally-strikes-the-dead`, `sunlight-sensitivity-kobold`, plus live `kind: "npc-turn"` probes (`npc-turn-owlbear-silent-beast`, `npc-turn-ignore-dead-hero`).
   - **Encounter Exits (5):** deterministic `kind: "exit"` probes exercising `exit-check-service.ts` directly (`exit-plan-not-deed`, `exit-verdict-fake`, `exit-gate-missing-member`, `exit-watch-breaks-brawl`, `exit-improvised-objective-backed`).
   - **Narration & Sequences (3):** `kind: "narrate"` outcome-honesty probe (`narrate-miss-no-fake-hit`) and multi-turn `kind: "sequence"` micro-scenes (`sequence-lantern-darkness-stealth`, `sequence-concentration-drop-and-recast`), mirrored in `apps/desktop/scripts/holdout/check-probes.json` and audited for saturation/separators via `pnpm --dir apps/desktop bench:audit`.

### Phase 4: Tighter Code Gates (& Optional Story Quality Judge) (Code Gates Done 2026-12-07; Ruling-Fault Adjudication Gate Added 2026-12-15)
- Promoted `stageDrops` and explicit structured `rulingFaults` to suite-scoped pass/fail gates (`benchV2.gates = { maxStageDrops: 0, maxRulingFaults: 0 }`) in `packages/bench/src/suite.ts`, `eval-reliability.ts` (`adjudicatePlaytest`), and `playtest-sweep.ts`, leaving `bench-v1` frozen and untouched.
- `pcLineHijacks` remains tracked in telemetry until Phase 1 live/scripted playtests confirm clean non-zero signal on real failures.
- Kept `deadNpcViolations === 0`, `deadContinues` cap, `repeats`, and `expectWorld` assertions gating.
- **Story Quality Judge (`bench-v2` or `bench-v2+`):** Only joins if all four fairness bars in `plans/bench.md` pass (enough labeled failing rounds per question, ≥80% catch & pass on test split, human-checked non-Claude rounds, second model family agreement). Never delay `bench-v2` code-checked launch waiting on judge calibration.

### Phase 5: Hill-Climb & Manual-Testing Runway → Archive `bench-v1`, Freeze `bench-v2`, Run & Publish
- **Status (2026-12-15):** Intentionally **not freezing `bench-v2` yet** — planning a multi-week runway of hill climbs (`climb:loop`), improvement-loop playthroughs, `failure:sample` triage, and manual testing in the app before locking the commit.
- **Site scaffolding done (2026-12-07):** `apps/bench/lib/archive.ts`, `/versions/[version]` (`apps/bench/app/versions/[version]/page.tsx`), `bench-v2` category labels/icons (`apps/bench/lib/models.ts`, `app/page.tsx`, `app/tests/page.tsx`, `app/versions/page.tsx`), and `pnpm --dir apps/desktop bench:archive` (`apps/desktop/scripts/bench/archive.ts`) are wired so `bench-v1` stays permanently browsable at `/versions/bench-v1` when `bench-v2` moves onto `/`.
- Verify zero-cost checks (`pnpm --filter @d20/gm-core test`, `pnpm --dir apps/desktop eval:check`, `pnpm --filter @d20/bench test`, `pnpm --filter @d20/bench-site check`, `pnpm bench:build`).
- Once `bench-v1` finishes, archive `bench-v1` (`pnpm --dir apps/desktop bench:archive`), freeze the game commit, tag `bench-v2`, run `bench:cases --suite bench-v2` (writes `cases.json` + `sent.json` at the frozen commit), run all models with `--suite bench-v2` (capturing `replies` and off-floor `stoppedBy` rulings on every probe run), and deploy with `pnpm bench:deploy`.

## Relationship to Other Docs
- `plans/bench.md`: overall D20 Bench architecture, fairness rules, cost guards, and `bench-v1` history.
- `plans/gm-evals-v2.md`: underlying eval harness & judge calibration phases (Section 6.2 hands off to this plan).
- `apps/bench/app/versions/page.tsx`: public-facing summary of `bench-v2` plans (keep aligned when `bench-v2` freezes).
