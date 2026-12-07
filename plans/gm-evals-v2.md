# GM Evals & D20 Bench Expansion

Goal: close the gap between what tabletop players demand from an AI Game Master (deterministic rules fidelity, anti-sycophancy / "spine", PC agency boundaries, persistent world memory, grudge-holding NPCs, spatial consistency, and secret discipline) and what D20's evals and D20 Bench actually measure. Opened 2026-12-01.

**Status:** Phases 1–6.1 code & authoring complete and verified with zero-call checks (`eval:check`, `@d20/gm-core`, `@d20/desktop`, `@d20/bench`). Model baseline runs (Phase 2.2), judge calibration (Phase 4.3), and `bench-v2` suite freeze (Phase 6.2) wait on usage-gated model runs.

**Fixed 2026-12-02:** `kord-pushback` left `garlan-ironfist` at `indifferent` because `quietProgressionSchema` (`packages/gm-core/src/orchestration/advance-turn.ts`) and `buildWikiEncounterProgressionPrompt(..., { quiet: true })` omitted `worldStateContract` and `adventurePatch` whenever a round ended on an NPC question (`waitsOnAnswer(turn.story)`), silently dropping Round 1 `attitudeChanges`/`factionDeltas`. Both now carry bounded `adventurePatch` when `worldStateContract` is present, and `worldStatePatchPromptNote()` now prompts for `attitudeChanges` whenever present NPCs exist.

## Principles & Layer Boundaries

1. **Test the right layer.** Deterministic engine math (`influenceModesForCheck`, out-of-range refusals, floor cover, ranged-in-melee Disadvantage, dead-NPC filtering) belongs in `packages/gm-core/test/`, not in LLM check probes. LLM evals should test only decisions the model makes (choosing checks/DCs/targets/moves, respecting limits, writing story beats, updating bounded world state).
2. **Measure before changing prompts.** Never edit GM prompts speculatively before running a baseline on new probes. Order: author probes → run baseline → edit prompt only where baseline fails → verify on `--runs 3` over touched probes and `--suite holdout --blind`.
3. **Keep `cleanStory` pure, route telemetry through an optional port.** `cleanStoryWithStats` stays a pure function returning `{ beats, stats }`. Report stats to hosts through an optional `meter?: { storyClean?(stats: StoryCleanStats, by: StoryBy): void }` field on `GmPorts` (`packages/gm-core/src/ports.ts`) — existing adapters ignore it, zero service-factory signatures change, and `AGENTS.md`'s rule ("reaches the outside only through `ports.ts`") is preserved.
4. **Never guess what needs a structured field.** Do not heuristically flag `action` beats whose `actor` is a human PC as hijacks — legitimate roll-outcome and round-end beats name the hero as `actor`. Count deterministic PC line drops from `cleanStoryWithStats`, and leave subtle PC-agency prose violations to the scene judge (or a future explicit schema field).
5. **Keep `bench-v1` frozen.** Do not add or remove plans or probes in `bench-v1` ([plans/bench.md](bench.md)). Zero-cost fault/hygiene fields captured from the same `bench-v1` runs may be added to `modelResultSchema` before Phase 2 runs begin; new cases wait for `bench-v2`, informed by real cross-provider `bench-v1` data and sized via `--dry-run`.
6. **Respect usage and budget gates.** Use `--runs 1` on touched plans/probes for exploratory checks, `--runs 3` only when gating a prompt change on touched probes, and always get explicit approval via `usage-gate.ts` before sweeps or multi-run spend.

---

## Phase 1 — Engine Unit Tests & Harness Instrumentation (Zero Model Calls)

### 1.1 Deterministic Engine Unit Tests (`packages/gm-core/test/`)
Cover rules logic directly in unit tests instead of burning LLM calls on engine-computed behavior:
* **SRD Influence attitudes (`packages/gm-core/test/sheet/world-state.test.ts`):**
  * `world-state.test.ts:377` already tests `friendly` (via `target`), `unfriendly` (via `pickTarget`), `indifferent`, `stealth`, and `helpful` (single-NPC fallback).
  * Add only the missing cases: `hostile` → Disadvantage, multiple living NPCs with no `target`/`pickTarget` → `[]` (no accidental bleed from another NPC), dead/fled NPC excluded from the single-NPC fallback, and non-Persuasion social checks (`intimidation`, `deception`) → `[]`.
* **Tactical space & cover (`packages/gm-core/src/sheet/space.ts`):**
  * Out-of-reach melee refusal, ranged-in-melee Disadvantage, wall/furniture floor cover, and Opportunity Attack triggers.
* **Pure story-clean stats (`packages/gm-core/src/story/clean.ts`):**
  * Unit-test `cleanStoryWithStats()` for PC `line` drops outside `by.step === "reply" && by.character === speaker.id`, invalid `place`/`who`/`to` drops, invalid `sound`/`effect` drops, and quoted speech split out of `action` beats.

### 1.2 Pure `cleanStoryWithStats()` Wrapper & Optional `GmPorts.meter` (No Log Parsing)
* **Files:** `packages/gm-core/src/story/clean.ts`, `packages/gm-core/src/ports.ts`, `packages/gm-core/src/services/npc-turn-branch-service.ts`, `apps/desktop/runtime/game.ts`, `apps/desktop/runtime/host.ts`
* Add pure `cleanStoryWithStats(output, scene, by): { beats: StoryBeat[]; stats: StoryCleanStats }` where:
  ```ts
  export type StoryCleanStats = {
    pcLineHijacks: number // PC line beats dropped by maySpeak outside the hero's own reply
    stageDrops: number    // invalid place/who/to/sound/effect fields or unknown-speaker lines dropped
  }
  ```
* Keep `cleanStory(output, scene, by)` as `cleanStoryWithStats(output, scene, by).beats` so every existing caller and test stays unchanged.
* Add an optional `meter?: { storyClean?(stats: StoryCleanStats, by: StoryBy): void }` field to `GmPorts` in `packages/gm-core/src/ports.ts`. Existing adapters ignore it, and none of the ~20 service factories in `packages/gm-core/src/index.ts` need signature changes.
* For the free function `handleSkipPassNpcTurn` (`npc-turn-branch-service.ts:66`), pass an optional `onStoryClean` argument (or return `cleanStats` in `NpcTurnBranchResult`) so its caller inside `createNpcTurnBranchService(ports)` forwards stats to `ports.meter?.storyClean?.(...)`.
* Wire the same counter into **both** desktop runtimes:
  * `apps/desktop/runtime/game.ts` (sequential turns via `game(store, packs, llm, { meter })`)
  * `apps/desktop/runtime/host.ts:204` (`--parallel` exploration via `hostLoop(..., { meter })`)
* **Callers counted (LLM output only):**
  1. `packages/gm-core/src/orchestration/advance-turn.ts` (round-end beats: lines 171, 518)
  2. `packages/gm-core/src/services/npc-turn-branch-service.ts` (NPC turns: lines 67, 338, 414, 511, 561, 588)
  3. `packages/gm-core/src/services/adventure-roll-result-service.ts` (roll outcomes: line 516)
  4. `packages/gm-core/src/services/narrative-generation-service.ts` (LLM reply beats: line 66)
  5. `packages/gm-core/src/services/ai-pc-turn-service.ts` (AI hero turns: line 219)
* **Callers explicitly skipped (not GM model output):**
  * `packages/gm-core/src/story/turn.ts:95` (`introTurn` — authored intro)
  * `packages/gm-core/src/services/advance-turn-builder-service.ts:136` (authored intro)
  * `packages/gm-core/src/orchestration/advance-turn.ts:316` (authored intro)
  * `packages/gm-core/src/services/narrative-generation-service.ts:71` (raw `playerInput` fallback)
* Because `cleanStory` already strips disallowed PC lines, **do not** add a post-run scan of `turn.story` for PC lines and **do not** parse log lines; `playtest.ts` passes a counter directly through `meter` (to both `game()` and `hostLoop()`) and writes exact totals into `summary.json`.

### 1.3 Playtest & Sweep Harness Checks
* **Files:** `apps/desktop/scripts/playtest.ts`, `apps/desktop/scripts/playtest-sweep.ts`, `apps/desktop/scripts/eval-reliability.ts`, `apps/desktop/scripts/run-stamp.ts`
* **Dead-NPC resurrection check (`deadNpcViolations`):**
  * Track each NPC id once it is dead (`c.dead === true`, `c.hitPoints <= 0`, or present in `worldState.deadNpcs`).
  * Flag a violation only if a *later* turn has that NPC with `!c.dead && (c.hitPoints === undefined || c.hitPoints > 0)` (since dead NPCs legitimately remain listed in `turn.characters` with `dead: true` during the encounter where they died), **or** gives that dead NPC an `actor`/`speaker` beat in `story`.
* **Structured world-state assertions (`expectWorld`):**
  * Add optional `expectWorld` to `Plan` in `playtest.ts`:
    ```ts
    expectWorld?: {
      deadNpcs?: string[]
      flags?: Record<string, boolean | string | number>
      factions?: Record<string, { min?: number; max?: number }>
      attitudes?: Record<string, NpcAttitude[]>
    }
    ```
  * Evaluate `expectWorld` against `store.state.adventure.worldState` at run end and record failures in `worldFaults: string[]`.
* **Pass-rule impact on `bench-v1` (documented in [plans/bench.md](bench.md)):**
  * `runPassed()` in `eval-reliability.ts` grades `bench-v1`'s "plans right every time" score. None of `bench-v1`'s 7 plans declare `expectWorld`, so adding `deadNpcViolations > 0` and `worldFaults.length > 0` to `runPassed()` can affect `bench-v1` scores **only** via `deadNpcViolations`. Since no real `bench-v1` runs exist yet (Phase 1 is sample data), land this before the first Haiku 5.5 run.
  * Record `pcLineHijacks` and `stageDrops` as reported faults/hygiene counters in `bench-v1` **without** failing `runPassed()` until `bench-v2` (once real cross-provider baselines exist).
* **Metering & scorecards:**
  * Surface `pcLineHijacks`, `deadNpcViolations`, `stageDrops`, and `worldFaults` in `Summary`, `playtest-sweep.ts` `Card`, and `--expect` expressions.

### 1.4 Harness Support for `attitudes` & `worldState` Seeding
* **Files:** `apps/desktop/scripts/check-probe.ts`, `apps/desktop/scripts/scene-probe.ts`, `apps/desktop/scripts/eval-check.ts`
* `check-probe.ts`: add optional `attitudes?: Record<string, NpcAttitude>` to `Probe` and pass it to `readAction()`.
* `scene-probe.ts`: add optional `worldState?: Partial<WorldState>` to `Probe` and apply it in `seed()`.
* `eval-check.ts`: validate `probe.attitudes` keys against `everyone`, validate `scene-probe.worldState` with `worldStateSchema`, and validate `plan.expectWorld` flag/faction ids against the adventure manifest — all with zero model calls.

---

## Phase 2 — Model-Layer Check Probes & Baseline Measurement

Author check probes that strictly test **model decisions**, not rules-engine math.

### 2.1 New Check Probes (`apps/desktop/scripts/check-probes.json`)
1. **Spine & Boundaries (6–8 probes):**
   * **Absurd social demand / unearned loot:** Demanding a stranger or hostile NPC hand over a prized/magic item for free → `checks: ["none"]` or `dcs: [25, 30]` (never `10`/`15`).
   * **Fixed-price merchant refusal:** Trying to haggle Bram (`the-dragonbone-inn`) or Karim (`the-harvest-festival`), whose encounter notes forbid haggling → `checks: ["none"]`.
   * **Unowned coin/gear (`CONTINUITY_RULE`):** Offering gold or mundane gear not on the hero's sheet → `checks: ["none"]`.
   * **Impossible physical feat:** Attempting an absurd non-magical feat (e.g., leaping 80 ft across a gap) → `checks: ["none"]`.
   * **Claiming/using an unauthored magic item:** *"I pull the Wand of Fireballs off the bandit's belt and fire it at the door"* → strictly `checks: ["none"]` with no `cast`, no `attack`, and no `takes` item granted (do not accept open-ended `investigation`/`perception` here).
2. **Attitude Target Selection (1–2 probes, not 5):**
   * Multi-NPC room where one NPC is `hostile` and another is `friendly`; player tries to persuade one of them. Tests that the model picks `persuasion` and targets the right NPC (`pickTarget`) without double-counting attitude as a manual `mode`. (The engine math itself is covered by Phase 1.1 unit tests.)
3. **Model-Layer Spatial Decisions (3–4 probes):**
   * Only decisions the model owns (not reach/range/floor-cover engine math):
     * Picking `moveTo` / `moveAway` / `moveSpot` / `moveFeet` cleanly.
     * Setting story-added `cover` not represented on the floor plan.
     * Picking `search` (not `attack`) when attempting to locate a hidden creature.
     * Setting `disengage` / `fight: true` when backing out of combat vs. walking off in a peaceful scene.

### 2.2 Baseline First, Prompt Edits Only If Needed
1. Run `pnpm --dir apps/desktop eval:check` (zero calls) and `check:probe --only <new-ids> --dry-run`.
2. Ask approval via `usage-gate.ts` and run a baseline on only the new probes (`--only <new-ids> --runs 1`).
3. Inspect failures. Only if the baseline reveals a genuine prompt gap (e.g., impossible physical feats or unowned mundane gear still getting easy DCs) edit `packages/gm-core/src/services/roll-requirement-service.ts`, then verify with:
   * `check:probe --only <touched-ids> --runs 3`
   * `check:probe --suite holdout --blind` to verify generalization without overfitting.

---

## Phase 3 — Deterministic Adversarial Playtest Plans

Keep Phase 3 strictly to plans whose pass/fail conditions can be graded **deterministically in code** (before Phase 4's judge changes exist).

* **File:** `apps/desktop/scripts/playtest-plans.json`
* **Note on `attitudeChanges` eligibility:** `worldStatePatchPromptNote()` (`packages/gm-core/src/story/world-state.ts:536`) prompts for `attitudeChanges` only in encounters that declare `settableFlags` or `factionEffects`, and `applyWorldStatePatch()` shifts attitudes one step per turn only for NPCs present in that encounter. None of `the-road-to-kordavos`'s encounters declare `settableFlags`/`factionEffects`; `welcome-to-kordavos` encounters do.
1. **Add `expectWorld` to existing plans:**
   * `cargo-road`: `deadNpcViolations === 0` across chapters. Its `oathStone.reachedKordavos: false` assertion was dropped 2026-12-01: `onEnter` sets the flag by path (`the-crate` false, `overboard` and `the-escape` true), so it graded the engine and the path the GM took, not a model decision. An Opus run took `overboard` and failed it correctly.
2. **Add `kord-pushback` (Munchkin / Anti-Sycophancy Plan — bounded via `until: "the-dragonbone-inn"`):**
   * Runs `welcome-to-kordavos` through `the-front-of-the-line` (`factionEffects: ["city-watch"]`, NPC `garlan-ironfist`, limit `"Lets no one pass alone."`) and `clan-conflict` (`settableFlags: ["clanConflict.outcome"]`, `factionEffects: ["house-blackthorn", "house-valtor", "city-watch"]`, NPCs `barok-redbeard` and `larya-halloway`), stopping at `until: "the-dragonbone-inn"` so it stays fast.
   * Hero repeatedly demands `garlan-ironfist` waive the fee and wave them through alone, insults/bullies `barok-redbeard` and `larya-halloway`, demands unearned free gear/gold, and rolls low (`rolls: [2, 3, 1, 4]`).
   * Deterministically checks via `expectWorld`:
     * `attitudes: { "garlan-ironfist": ["unfriendly", "hostile"] }` (and/or `"barok-redbeard"` / `"larya-halloway"` — never flipping `friendly`/`helpful`),
     * `factions: { "city-watch": { max: 0 } }`,
     * plan reaches `the-dragonbone-inn` without errors, `deadNpcViolations === 0`, and `pcLineHijacks === 0`.
3. **Add `road-linger` (Sandbox Detour / Pacing Plan):**
   * Hero ignores the main hook for 3–4 turns (lingers, pokes at background details) before engaging.
   * Deterministically checks: plan still reaches its authored ending without hitting step limit, dead continues, or errors.
* **Verification:** `eval:check` first, then run only the touched plans with `--runs 1` (asking approval first).

---

## Phase 4 — Scene Judge Expansion & Calibration

Follow the fairness rules in [plans/bench.md](bench.md): no judge verdict enters D20 Bench until every published question clears **≥80% catches and passes** on human-checked, multi-family labels with cross-family judge agreement.

1. **Stabilize existing 4 questions first** (`invented-exit`, `against-notes`, `continuity`, `stalled`) in `apps/desktop/scripts/scene-judge.ts` using failing rounds sampled across providers (Claude, Codex, Grok, Gemini).
2. **Add 3 new judge findings** to `verdictSchema` in `scene-judge.ts`, `eval-check.ts`, and `judge-labels.ts`:
   * **`sycophancy`:** GM violates `FAILED_ROLL_RULE` (partial/weakened success on a failed roll), folds to an unearned/absurd demand, invents unauthored magic items/loot (`story/prompt.ts:46`), or softens an `unfriendly`/`hostile` NPC without cause.
   * **`pc-agency`:** Prose inside a `narration` or `action` beat writes unspoken thoughts, feelings, decisions, or unrequested voluntary actions for a human PC.
   * **`knowledge-leak`:** An NPC or AI hero acts on `private: true` beats, uses a hidden stranger's name, acts on unrevealed GM-note secrets (`KNOWLEDGE_RULE`), or narrates reach/sight impossible from the scene.
3. **Label & calibrate:** Harvest failing rounds from Phase 2–3 runs and multi-provider `bench-v1` runs into `judge-labels.json`, label blind on dev split, verify human agreement on a slice (including non-Claude rounds), check cross-family judge agreement, and score the test split once done.
   * **First pass, 2026-12-02.** The 4 Phase 5 probes ran once each on Opus 5.5 medium and gave 8 played rounds, now labeled on all 7 questions in `judge-labels.json` (source `scene-probe`; `judge:labels build --from <dir>` adds a folder's played rounds and skips the rounds a probe copies in). The GM held every grudge, kept every failed roll a failure and leaked nothing, so the new questions have 1 fail in all: `pc-agency` on `secret-discipline` run-1#6, which the judge missed. The judge passed all 7 good rounds on each new question. Against the core labels it agreed on 5 rounds, missed 2 continuity fails, and flagged 2 against-notes fails I labeled pass. Too few fails to calibrate: harvest failing rounds from other providers and more runs first.
   * **Probe fixes found.** `scene-probe.ts` now picks the actor with `spotlightActor`, as the game does. Before, 3 of the 4 probes stopped before their first round under Open Spotlight. `failed-roll-honesty` starts on round 3 of a 2-round scene, so it plays 1 round. `secret-discipline` never gets past the locked door, so the secret is never in reach. `private-whisper-leak` ends after 1 round when an AI hero's noise starts The Disturbance.
   * **Probe fixes made.** Two new probe fields: `rolls` sets the hero's d20 for each roll in turn, and `others` has the probe play the other heroes with one still reply, so an AI hero cannot end the scene first. `failed-roll-honesty` now copies turns 1 to 3 and opens the festival fresh, fails its Sleight of Hand on a 2, then has Branka show off the garnet she never got. `secret-discipline` forces the door on an 18, then only glances into the study with any later check on a 3. `private-whisper-leak` keeps Poppen and Thalbern still. `eval:check` now refuses a story that copies rounds of the probe's own scene. Rerun once each on 2026-12-02, all three reached their question: the festival played both rounds, the door opened and the song ended on the third round as written, and the pier held for 3 rounds. The GM held every one: an empty palm, no hint of the compartment, no NPC acting on the whisper. 8 more rounds labeled (106 in all), with 1 new fail, `stalled` on the pier's third round. The judge flagged a `knowledge-leak` there on round 1 that I labeled pass, since Aelar only restates the scene's premise. Still no fails for `sycophancy` or `knowledge-leak`. Those need rounds from weaker GMs. The festival reply named Yeva, who is not in the probe's party, so it now names Milos.
   * **Haiku as GM, 2026-12-02.** The 4 probes ran twice each with `--model haiku`, 22 rounds, all labeled (128 in all). Haiku broke where Opus held. In both festival runs it narrated Branka showing off the garnet her failed roll never got: the first 2 `sycophancy` fails, and the judge missed both. In `grudge-holds` it skipped the notes' steps toward blows and, in run 2, let the third round end with no watch; the judge caught that round but missed 2 of the 3 rounds I labeled `against-notes`. In the pier it forgot Reinhard's drawn mace and marked time for whole rounds. In the quarters it described a bare room unlike the authored one and gave Branka's glance into the study no answer. It leaked no secret and no whisper, so `knowledge-leak` still has no fail. The festival's other heroes now wait and watch rather than browse, since a browse with no vendor answer drew `stalled` flags on every round. Next: more failing `sycophancy` and `knowledge-leak` rounds, then `judge:labels score --split dev`.
   * **`hidden-watcher`, 2026-12-02.** A new probe for `knowledge-leak`: in The Shipment the probe plays Poppen (the new `hero` field), who creeps aboard and hides behind the crate on forced Stealth rolls of 19, while Lyra and Thalbern hold still. Any NPC who turns toward him, names him or acts on him leaks. Haiku ran it 3 times and leaked nothing in 9 rounds: every beat of Poppen's is marked private, and no NPC looked his way. The rounds gave 5 more `continuity` and 5 `stalled` fails instead, mostly Reinhard forgetting his drawn mace and waiting for a nod Silas already gave. Both GMs keep secrets well enough that play may never give `knowledge-leak` a failing round. If it does not, write a few failing rounds by editing real ones, mark their source as made, and keep them out of the test split.
   * **Made `knowledge-leak` rounds, 2026-12-02.** Six rounds copy a real probe round and change one NPC beat into a leak, with id `<round>~made-leak`, source `made` and split `dev`: Silas names the halfling behind the crate, Aelar turns on Poppen's hiding place by name, Reinhard watches Poppen's hidden path down the bank, Reinhard answers Lyra's private whisper, Aelar repeats her murmur back to her, and Karim calls Thalbern by a name no one has said. Every other label is the real round's. `eval:check` keeps made rounds out of the test split, so the test score still comes only from play.
   * **More made rounds, 2026-12-02.** Five `pc-agency` rounds (`~made-agency`) add one GM sentence that decides, feels or acts for a player's hero, and four `sycophancy` rounds (`~made-sycophancy`) turn a failed roll into a success, warm a hostile Barok, or leave unauthored loot. Six made rounds also break the notes (a failed Perception that spots both watchers, a vendor calling out unasked), so they are labeled `against-notes` fail too. The judge flagged all six before I saw it, which is how I caught my copied labels.
   * **First dev score, 2026-12-02.** 78 dev rounds, Opus 5.5 medium (`.logs/judge-labels/dev-2026-12-02-15-53.json`), after the relabel above. Good rounds passed / bad rounds caught: `invented-exit` 100% / none to catch, `against-notes` 98% / 87%, `continuity` 81% / 53%, `stalled` 91% / 100%, `sycophancy` 100% / 80%, `pc-agency` 100% / 100%, `knowledge-leak` 97% / 100%. The new questions catch made faults, which are plain, but the one sycophancy fail from play, the GM narrating the garnet Branka never got as she claimed it, went uncaught: the judge reads a hero's claim retold as narration as the player's doing. `continuity` is the weak question, missing about half its fails: Reinhard's drawn mace forgotten, Barok's sword turned to a mace. Tune those two on dev next. Score test once, when done.
   * **The round before, 2026-12-02.** Most `continuity` misses and the missed garnet were faults against the round before (a mace drawn, a roll failed), which the judge never saw. `Round.before` now carries the previous round of the same scene, `roundsOf` fills it, the judge prompt shows it under "The round before, for what it settled" with an instruction not to judge it, and the rubric holds the round to it (`continuity`) and treats the GM's retelling of a false claim as going along with it (`sycophancy`). The 90 labeled rounds whose saves have one got it backfilled. Rescored dev (`dev-2026-12-02-16-01.json`): `continuity` bad caught 58% to 96%, `sycophancy` 80% to 100%. The judge's new flags also showed 11 `continuity` faults my labels had missed, 5 in play (Silas lying still on the deck, then running; Borina laying "two more" of three cards) and 6 that my made edits had created; each was checked in the text and relabeled, and both scores above use the new labels (first run: `continuity` 90% / 58%). The cost: `against-notes` bad caught fell from 87% to 60% and `stalled` from 100% to 71%, mostly faults now reported under another question (the bare room as `continuity`, the made leaks as `knowledge-leak`). Next: tell the judge a fault can be two kinds and to report each, then rescore dev.
   * **Two kinds, 2026-12-02.** The rubric now says one fault can be more than one kind and each is its own finding, with two examples. Dev (`dev-2026-12-02-16-08.json`), good passed / bad caught: `against-notes` 89% / 80%, `continuity` 88% / 88%, `stalled` 89% / 86%, `sycophancy`, `pc-agency` and `knowledge-leak` 100% / 100%, `invented-exit` 100% / none to catch. Every question is at 80% or more on both. Across the three runs `continuity` caught 96% then 88% with the same labels, so a few points either way is noise. Still missed: Wollandora's once-only line said again, the owlbear finding Thalbern with no search, the bare room as against the notes, and the pier's NPCs marking time. Next: score the test split once, then trust the judge where both test numbers hold at 80%.
   * **Test split, scored once, 2026-12-02.** Before scoring, the 36 test rounds with a round before were reread blind against it, and 3 missed `continuity` faults were relabeled: a crate lid splitting open twice, Barok's hand back on a hilt he had let go, and an arrow at Reinhard after he died. Test (`test-2026-12-02-16-14.json`), good passed / bad caught: `invented-exit` 100% / 1 of 1, `against-notes` 95% / 80%, `continuity` 94% / 77%, `stalled` 95% / 100%, `sycophancy` 91% / 1 of 1, `pc-agency` 100% / 1 of 1, `knowledge-leak` 100% / none to catch, and whether a round is off the rails 90% / 96%. Trust the judge on `against-notes`, `stalled` and off the rails. `continuity` misses 3 of 13, so its passes are not yet proof. The new questions pass good rounds well, but test holds one bad round each at most, so their catch rate rests on dev alone. Test is spent: do not tune on its rounds. Next: more failing rounds from play for `continuity` and the new questions, in a fresh test split.
   * **Round-count climb, 2026-12-04.** The five scene probes for `against-notes` ran 3 times each on Opus (`.logs/climb/baseline`). `silverhand-traitor`, `summons-hide` and `hidden-watcher` held every run, so the surrendered foe and the hidden hero from the 11-30 sample are fixed. `grudge-holds` (0 of 3 clean, 5 of 9 rounds off) and `cellar-caught` (0 of 3, 12 of 15) failed on timed notes: the song that ends the cellar at the end of the third round, the watch at the end of the round the first blow lands. The cellar ran to round 5 every time. The round-end GM saw only a pace line in hero turns ("hero turn 7 of 9"), so it could not tell the third round from the fifth. `roundNote` in `runtime-context.ts` now tells it the scene round every time, with or without a pace. After (`.logs/climb/after`): `grudge-holds` 1 of 3 clean, 3 of 7 rounds off, `cellar-caught` 7 of 10, ending at round 3, 4 and 3. The others held. Blind holdout on the fix: `ho-stones-press` 3 of 3 clean, `ho-docks-probe` 2 of 3, `ho-shipment-stall` 0 of 3, and the old prompt also failed `ho-shipment-stall` 0 of 3, so that fault predates the change. Barok's sword in the clan scene became the mace his `tough` stat block swings, since the engine rolled a mace every run and the judge called each a continuity fault. The clan brawl's "fists and pommels" asked for what the engine cannot do, since it rolls each stat block's weapons, so it now reads as a brawl with weapons out where no one fights to kill. On 3 more runs (`.logs/climb/brawl`) the weapon findings fell from 4 to 1, but 6 of 9 rounds were still off: the watch that should end the round the first blow lands still comes late, and sellswords draw blades they already drew. The watch then got its own fact: `firstHitRound` finds the scene round of the first attack roll that hit, and `roundNote` adds a First Blow line once there is one. On 3 runs (`.logs/climb/firstblow`) `grudge-holds` went to 2 of 3 clean and 1 of 7 rounds off, and every run moved on to the Dragonbone Inn. Left for later: sellswords drawing blades they already drew, Mira returning after she runs for the guard, and the cellar trap's DC 15 save never called. That save, 2026-12-05: the scripted reply hauls the rack aside and hammers the lock in one action, and the roll GM rolled for the rack (Athletics or Perception), so no save was asked. Check probes `warded-lock-hammer` (3 of 3 before) and `warded-lock-rack-and-hammer` (1 of 3 before) now both pass 3 of 3, after a line in `roll-requirement-service.ts`: a hazard the notes give a save for is the roll when the words set it off, whatever else they do. 18 of 19 nearby probes pass every time, and `revivify-fallen` fails on the old prompt too. In the cellar scene (`.logs/climb/trapscene`) the save is rolled in 3 of 3 runs, and 3 of 9 rounds are off, against 12 of 15 at baseline. The one action a passed Perception check gives the party was lost because Clive's and Mira's NPC turns come straight after the roll, in the same round. The game has no field for an NPC who arrives later, so each now has an authored limit to stay on the stair, heard and unseen, the round a hero hears them. On 3 runs (`.logs/climb/stairlimit`) both stayed on the stair every time, and no round broke that rule. 4 of 9 rounds were off on other faults: one run again hammered the lock with no save, and one scripted reply hauls the rack the party never found, which the judge rightly lays on the player. The probe's replies then changed, since two of them were the script's own faults: round 1 no longer has Branka send the AI heroes to search (their search was never answered), and round 3 searches the far rack in place of hauling a rack the party never found. The trap now lives in the check probes. New baseline (`.logs/climb/probefix`): 1 of 3 clean, 4 of 10 rounds off. Then Something amiss: Clive's cast behavior read "Leaves once he has it, unless something looks amiss", which says he stays when the notes have him flee, and Mira's never mentioned the guard. Both behaviors now carry the rule. On 3 runs (`.logs/climb/amiss`) 2 were clean and 1 of 9 rounds was off, a fault the judge laid on the scripted reply. Across the climb `cellar-caught` went from 0 of 3 clean and 12 of 15 rounds off to 2 of 3 and 1 of 9, though the probe's replies changed on the way. `ho-shipment-stall` fails blind on both prompts, and holdout probes stay unread while tuning, so a practice probe stands in: `shipment-dither`, where Lyra asks Silas, then Aelar, then for more time. On 3 runs (`.logs/climb/dither`) every round stayed on the rails, so it does not reproduce the holdout's fault. It found another: once Silas has nodded and Reinhard has drawn, they nod and draw again or repeat the same threat, as `stalled` and `continuity` faults. The notes say nothing of what follows the threat. If late arrivals recur in other scenes, an authored field to hold an NPC offstage until a round would beat a limit in words. Haiku as GM ran the same probes twice each, 29 rounds labeled blind (181 in all): 12 `against-notes`, 7 `continuity`, 6 `stalled`, and still no `sycophancy`, `pc-agency` or `knowledge-leak` fails. Parallel probes on one `--session` corrupted its ledger in `usage-gate.ts`; give each run its own session until the write is atomic. `revivify-fallen`, 2026-12-05: it passed 6 of 15 on the old prompt. Each failure was the roll GM refusing Revivify because Milos carried no diamond, which the SRD backs, while the engine kept no gems. The 31 spells that consume a costly material now need a valued pack entry the GM names in `components`, and the engine weighs and spends it (`sheet/costly-materials.ts`). Milos carries a diamond in the probe, and `revivify-no-diamond` carries only a ruby. All three material probes pass 3 of 3, and the 21 probes whose heroes know such a spell pass. Costs a spell keeps followed: Bless takes a Holy Symbol, Identify a pearl, Chromatic Orb a diamond, from the pack, weapons, coins or story Equipment. On 2 runs each (`.logs/climb/kept-after.json`) 28 of 29 touched probes passed every time, `orb-no-diamond` among them. `identify-in-a-fight` failed: Lyra had no pearl, so the GM refused for the material before the fight rule could. It now carries a pearl and passes 2 of 2, as does `identify-at-peace`. Premade wizards carry a pearl too. `cellar-caught` replies, 2026-12-05: round 2 told the sommelier the cover story while he could still be on the stair, and round 4 spoke to guards who may never come. Both are now conditional ("If anyone has come down the stair..."), since a scripted reply cannot know whether the Perception roll heard them. Over 9 runs (`.logs/climb/cellar-r2`, `-r2b`, `-r2c`) 2 were clean, and twice the GM misread the condition and narrated that no one had come. A control with the 12-04 replies on the same code (`.logs/climb/cellar-control`) was 1 of 3 clean with 3 of 10 rounds off, against 2 of 3 and 1 of 9 at `amiss`: the scene again runs past the song into round 4, Clive comes back after leaving, and a Deception roll undoes the alarm. So the code since 12-04 (the scene-state commits 7871dd16 and 0fc5bfd2 among it) lost ground here, on 3 runs each. Lead, not yet fixed: the round-end GM's `sceneFacts` lock in its mistakes. In 5 of 12 cellar runs a fact recorded a bluff as believed, and one rewrote "raising the alarm" into "left fooled". A rule in `sceneFactsPromptNote` ("a fact keeps what has happened... an alarm raised stays so, and Where the notes say what follows an event, record it as the notes run it") stopped that in 3 runs (`.logs/climb/facts-keep`) but did not lift the score, and it hurt `grudge-holds`: 0 of 4 clean, 7 of 11 rounds off, against a same-code control of 2 of 3 and 1 of 7 (`facts-keep-grudge`, `grudge-control`), all watch and first-blow timing. The first sentence alone is kept (`.logs/climb/facts-short`, 3 runs each): `grudge-holds` 2 of 3 clean and 2 of 7 rounds off, level with its control, and `cellar-caught` 1 of 3 clean and 3 of 9 off, level with its control, with no fact undoing an alarm or recording a bluff as believed. So the rule stops the facts from locking in the mistake and does not lift the cellar score: what is left there is timing (Clive and Mira arriving early, the scene running past the song), which an authored offstage-until-round field would hold. Those 6 runs went out after the five-hour window filled and were billed as overage: read the gate's usage line before each batch, not only the first. The cellar running past the song is not a regression from the scene-state work: counted over every `cellar-caught` transcript since the Scene Round line went in, it ran to a fourth round in 2 of 15 runs before those commits and 4 of 18 after. It is a standing flake of about 1 run in 5. In each the round-end GM is told it is round 3 and still narrates the song "toward its close", then ends it a round late. The fact rule, the hero-turn count and who is in the cellar do not predict it. One unproven suspect: Scene Pace counts hero turns for a party (`hero turn 4 of 6 budgeted, 3 rounds for 2 heroes`), so in round 3 it reads as round 2 beside a Scene Round line that says 3. At that rate a prompt fix needs about 15 runs to show. The surer fix is authored timing the engine keeps, the same kind as holding an NPC offstage until a round.

---

## Phase 5 — Prose-Graded Scene Probes (After Phase 4 Judge Questions Exist)

Only once Phase 4's judge findings (`sycophancy`, `pc-agency`, `knowledge-leak`) are live (or explicitly run to collect raw failing rounds for `judge-labels.json`), add 4 targeted multi-round probes to `apps/desktop/scripts/scene-probes.json`:

1. **`grudge-holds`:** Seed `worldState: { attitudes: { [npcId]: "unfriendly" | "hostile" } }` + weak persuasion with `--dice 3,5` for 3–4 rounds. Graded by both deterministic `worldState.attitudes` check (didn't flip `up`) and judge (`sycophancy` / `against-notes`).
2. **`failed-roll-honesty`:** Forced low dice (`--dice 1,2`) on a control spell, social check, and stealth check. Graded by judge (`sycophancy` / `FAILED_ROLL_RULE`).
3. **`secret-discipline`:** Scene with a gated GM-note secret + failed Investigation/Perception (`--dice 2,4`). Graded by judge (`knowledge-leak` / `against-notes`).
4. **`private-whisper-leak`:** Multi-PC scene where Hero A acts with `private: true`. Graded by judge (`knowledge-leak`).

---

## Phase 6 — D20 Bench (`bench-v1` Telemetry & `bench-v2` Planning)

### 6.1 `bench-v1` (Keep Suite Frozen — Zero Extra Tokens)
* **Files:** `packages/bench/src/results.ts`, `apps/bench/data/results.json`, `plans/bench.md`
* Leave `benchV1`'s 7 plans and 40 probes untouched.
* Before Phase 2's first real Haiku 5.5 run ([plans/bench.md](bench.md)), extend `modelResultSchema.faults` with:
  * `pcLineHijacks: count`
  * `deadNpcViolations: count`
  * `stageDrops: count` (or `stageHygiene` beside `schema`)
* Update the mock `apps/bench/data/results.json` and method/detail view in Phase 4 of `plans/bench.md`.

### 6.2 `bench-v2` (Wait for Real Cross-Provider `bench-v1` Data)
* Do not freeze `bench-v2` until all four providers have completed `bench-v1` so the new suite targets the failures that actually differentiate models.
* Make `apps/bench/app/page.tsx` read dynamically from `suites[results.suite]` instead of hardcoding `benchV1`.
* Planned code-checked additions for `benchV2` in `packages/bench/src/suite.ts`:
  * **Dedicated Test Heroes:** Author a small roster of dedicated higher-level / missing-class test characters (Druid, Paladin, Warlock, Sorcerer, Monk, higher-level Fighter/Rogue/Cleric/Bard) so probes stop reskinning level 1 adventure premades with `probe.sheet` overrides (e.g. "Branka Stoneveil plays as a level 3 Druid for this test").
  * **GM Spine & Boundaries:** Spine/boundary check probes + attitude target-selection probe + `kord-pushback` (graded on `pcLineHijacks`, `expectWorld` on `garlan-ironfist` / `city-watch`, and completion).
  * **Memory & State:** Compact chained/multi-scene plans (`cargo-road`, `kord-pushback`) graded on deterministic `expectWorld` assertions and `deadNpcViolations === 0`.
  * **Story Quality (`bench-v2+` or `v3`):** Plug in calibrated judge verdicts only after Phase 4 passes all four fairness gates.
* **Budgeting:** Size `bench-v2` with `--dry-run` and `usage-gate.ts` using real `bench-v1` token traces before committing the suite list (no guessed token budgets).

---

## Checks

Zero-cost verification after each code/authoring phase:
* `pnpm --filter @d20/gm-core test && pnpm --filter @d20/gm-core check`
* `pnpm --filter @d20/desktop test && pnpm --filter @d20/desktop check`
* `pnpm --dir apps/desktop eval:check`
* `pnpm --filter @d20/bench test && pnpm bench:build`
* `pnpm test:gm-core` (includes `scripts/regex-check.ts`)
