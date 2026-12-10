# Playtest Agents & Self-Improvement Loops

Goal: build one shared playtester core that powers both (1) an **in-app Creator Playtester** for authoring and polishing local adventure packages in `apps/desktop`, and (2) a **repo-side Dev Autonomous Climb Loop** that discovers failures with adaptive AI players, freezes them into permanent regressions, triages root causes, and verifies fixes against multi-run and blind holdout gates. Opened 2026-12-10.

---

## Core Principles & Safety Boundaries

1. **One shared core, two safe surfaces.** Persona definitions, adaptive player turn generation, deterministic diagnostics, root-cause triage, and encounter-patch validation live in pure TypeScript under `packages/gm-core/src/playtest/`. Both the desktop runtime and CLI scripts import it.
2. **Never self-modify core engine or global GM prompts in the shipped app.** The in-app Creator Playtester can read any installed adventure, create an editable local creator copy under `creator/<id>/`, and propose/apply targeted diffs strictly to that creator pack's encounter authoring fields (`gmNotes`, `intro`, `npcRefs[].behavior`, `npcRefs[].limits`, `roundBudget`). It never touches global prompts or engine rules.
3. **Human-in-the-loop by default.**
   - **Creator UI:** Proposes structured encounter diffs; the creator explicitly reviews and clicks **Apply & Re-test Encounter**.
   - **Dev Climb Loop:** Always isolates work in a separate git worktree/branch (`pnpm wt:light` / `git worktree`), respects a strict `--budget` and `--max-calls` cap via `usage-gate.ts`, and stops with a reviewable branch + before/after scorecard — never pushes or auto-merges to `main`.
4. **Enforce the fix hierarchy (no prompt bloat for engine bugs).** Every finding is triaged before patching in strict priority order:
   1. `engine-schema` — deterministic rules/state/schema bug (highest priority; zero flake)
   2. `adventure-content` — contradictory NPC limits, missing clues/timing, statblock mismatch
   3. `gm-prompt` — only when neither engine state nor authored content can solve it
   4. `stage-camera` — staging/sight-line/figure issue caught in live mode
5. **Structured fields over regexes.** All player turns, triage judgments, and encounter fix proposals use Zod schemas (`generateObject`), matching `AGENTS.md` and `scripts/regex-check.ts`.
6. **Zero-call testability.** Every module (personas, player prompt builder, diagnostics, crystallizer, climb-loop state machine, creator pack patcher, runtime RPC) is unit-tested with deterministic mocked LLMs so CI verifies the entire system with zero token spend.

---

## Architecture

### Layer 1 — Shared Playtester Core (`packages/gm-core/src/playtest/`)

- **`personas.ts`**: Built-in playtester persona catalog (`faithful`, `munchkin`, `staller`, `sneak`), each defining:
  - `id`, `name`, `tagline`, `goal`, `styleRules`, `defaultRolls` (dice strategy: e.g., `munchkin` forces low rolls `[2, 3, 1, 4, 5, 2]` to stress `FAILED_ROLL_RULE` and anti-sycophancy; `sneak` pairs high Stealth with low Perception), and `probeFocus` (which judge faults it hunts).
  - `buildPlaytesterPrompt()` + `playtesterTurnSchema` (`{ action, line, intent, targetId, privateAction }`) and `decidePlaytesterTurn()` using `Llm["generateObject"]`.
- **`report.ts`**: Unified deterministic + judge diagnostic report (`PlaytestReport`):
  - Pure deterministic detectors over `TurnRecord[]` + `RuntimeArtifacts` + `WorldState` + `StoryCleanStats`:
    - `deadNpcViolations`, `repeats`, `pcLineHijacks`, `stageDrops`, `deadContinues`, `stalledEncounters` (encounters exceeding `roundBudget` or repeating without progress), `unvisitedEncounters`, `errors`, `flagsSet`, `ended`.
  - Merges optional `scene-judge` findings per encounter (`EncounterReport`).
  - `triageFindings()`: deterministic + optional LLM root-cause classifier producing prioritized `TriagedFinding[]` with bucket (`engine-schema` | `adventure-content` | `gm-prompt` | `stage-camera`), severity (`blocker` | `major` | `minor`), encounter id, turn order, evidence quote, and concrete next action.
- **`patch.ts`**: Safe encounter-authoring patch contract (`EncounterPatch`, `encounterPatchSchema`):
  - Scoped strictly to one encounter's authored fields: `gmNotes` (replace or append note), `intro`, `roundBudget`, and per-NPC `npcUpdates` (`behavior`, `addLimits`, `removeLimits`, `silent`, `waits`, `proactive`).
  - `applyEncounterPatch(artifacts, patch)` returns a cloned `RuntimeArtifacts` + human-readable line diff summary (`PatchPreview`) without mutating inputs.
  - `buildEncounterFixPrompt()` + `proposeEncounterFix()` asks the model to draft a minimal `EncounterPatch` given an `EncounterReport` and the encounter's current authored data.

### Layer 2 — Persona CLI & Live Stage Drivers (`apps/desktop/scripts/`)

- **`playtest.ts` (`--persona <id>`)**:
  - Supports running any adventure without writing fixed lines: `pnpm --dir apps/desktop playtest --adventure <id> --persona munchkin [--max 30] [--judge]`.
  - Also supports `--persona <id>` on an existing plan name (uses the plan's adventure/party/until/expectWorld with adaptive replies instead of brittle static lines).
  - Writes `report.json` (the unified `PlaytestReport`) alongside `summary.json`, `log.txt`, and `adventure.sqlite`.
- **`playtest-live.ts`**:
  - Drives `apps/desktop/src/autopilot.ts`'s existing `live: true` (`turn.json` → `reply.json`) bridge using the same `decidePlaytesterTurn()` persona agent, letting creators and developers watch an AI persona play live on the 3D stage while logging camera shots and stage faults.

### Layer 3 — Dev Autonomous Climb Loop (`apps/desktop/scripts/climb-loop.ts`)

CLI: `pnpm --dir apps/desktop climb:loop --adventure <id> [--persona munchkin] [--rounds 3] [--budget 150000] [--max-calls 80] [--dry-run] [--worktree]`

State machine (tested cleanly in `climb-loop.test.ts`):
1. **Preflight & Isolation**: Validates repo state, optionally creates an isolated git worktree (`git worktree add`), initializes a per-run session ledger in `usage-gate.ts`, and checks token/call budget before each phase.
2. **Discover**: Runs adaptive persona playtest(s) + deterministic diagnostics + `scene-judge` (optional / budget-gated) to produce a `PlaytestReport`.
3. **Crystallize**: Converts confirmed failures into frozen regression specs (`crystallizeFailure()`):
   - Single-turn ruling faults → candidate `check-probes.json` entry
   - Multi-round scene/state faults → candidate `scene-probes.json` entry (referencing the saved `adventure.sqlite` turn right before the failing scene)
   - Writes candidates into the run's artifact directory (and optionally into a `--write-probes` target file after `eval:check` validation).
4. **Triage & Propose**: Ranks findings via `triageFindings()` (*Engine/Schema → Adventure Content → GM Prompt*). For `adventure-content` findings, proposes an `EncounterPatch` (and markdown diff if source files exist); for `engine-schema` or `gm-prompt` findings, emits a structured patch brief + regression probe so fixes never bypass human or test review.
5. **Gate**: Runs zero-call checks (`@d20/gm-core` tests, `eval:check`) + touched-probe multi-run gate (`--runs 3`, `alwaysFail==0,everyTime>=baseline`) + blind holdout check (`--suite holdout --blind`) before accepting any iteration.
6. **Stop Rules**: Stops cleanly when (a) zero blockers/off-rails remain, (b) budget/call cap is reached, (c) `--rounds` limit is reached, or (d) 2 consecutive rounds fail to improve the scorecard. Writes `climb-report.md` and `climb-state.json`.

### Layer 4 — In-App Creator Playtester (`apps/desktop/runtime/playtest.ts` + `apps/desktop/src/playtest-page.tsx`)

- **Runtime (`apps/desktop/runtime/playtest.ts`)**:
  - Handled by `runtime/main.ts` under `kind: "playtestList" | "playtestRun" | "playtestSuggestFix" | "playtestApplyFix" | "playtestRetestEncounter" | "playtestForkCreator"`.
  - Exposed via dedicated Tauri command `playtest_command` in `apps/desktop/src-tauri/src/main.rs` (skipping the active game save lock, using scratch SQLite stores under `<dataDir>/playtests/<runId>/`) and mirrored in `apps/desktop/vite.config.mjs` `/__preview`.
  - **`playtestForkCreator`**: Clones any bundled/installed adventure's story pack into `<dataDir>/creator/<id>/` (with `package.json` + `story/pack.json`) so a creator can safely iterate locally without touching bundled files.
  - **`playtestRun`**: Runs an adventure headless with 1+ chosen personas, optional dice mode (`persona` | `random` | `low`), turn budget, and optional LLM round judging; saves `adventure.sqlite` + `report.json` under `<dataDir>/playtests/<runId>/`.
  - **`playtestSuggestFix`**: Calls `proposeEncounterFix()` for a selected encounter/finding and returns the `EncounterPatch` + `PatchPreview` diff without writing to disk.
  - **`playtestApplyFix`**: Validates & applies the `EncounterPatch` strictly to `<dataDir>/creator/<id>/story/pack.json` (atomic temp-write + rename, recomputed `makePack()` version hash; auto-forks creator pack only when explicitly confirmed).
  - **`playtestRetestEncounter`**: Seeds a scratch `LocalStore` from the saved `adventure.sqlite` right before the patched encounter (same mechanics as `scene-probe.ts`), replays only that encounter (default 3–4 rounds) with the same persona against the freshly patched creator pack, and returns a before/after encounter comparison.
- **Desktop UI (`apps/desktop/src/playtest-page.tsx`)**:
  - Accessible from `AppHeader` as **Playtest** (`Page = "adventures" | "characters" | "hosting" | "playtest"`), using the desktop app's **Stage & Game UI** dark surface, `@d20/ui` primitives (`Button`, `Chip`, `SectionDivider`, `cardVariants`, `Presence`, `Heading`), and `@d20/ui/pen-icons` only (matching `DESIGN.md`).
  - Left/top controls: Adventure picker (marking local `creator/` packs), Persona cards (Faithful / Munchkin / Staller / Sneak), Max turns & judge toggle, Run Playtest button (with clear usage notice + steady loading state).
  - Results view: Run summary metrics (`ended`, `rounds`, `deadNpcViolations`, `pcLineHijacks`, `stageDrops`, `repeats`, `offRails`), encounter-by-encounter accordion with transcript + triaged findings, and for each finding: **Suggest Fix** → inline diff preview → **Apply & Re-test Encounter** → before/after verdict badge.

---

## Verification Plan (Zero-Call Automated Checks)

1. `packages/gm-core/test/playtest/playtest.test.ts`: Tests personas, prompt building, mocked `decidePlaytesterTurn`, deterministic fault detection, root-cause triage ordering, and `applyEncounterPatch` immutability + diff previews.
2. `apps/desktop/runtime/playtest.test.ts`: Tests end-to-end headless persona run with a mocked `Llm`, report persistence, creator pack fork/patch atomic writes, and single-encounter re-test seeding from prior turns.
3. `apps/desktop/scripts/climb-loop.test.ts`: Tests failure crystallization (`check-probe` & `scene-probe` generation), triage priority enforcement, budget/stall stop rules, and `--dry-run` execution with zero model calls.
4. Full repo checks:
   - `pnpm --filter @d20/gm-core test && pnpm --filter @d20/gm-core check`
   - `pnpm --filter @d20/desktop test && pnpm --filter @d20/desktop check`
   - `pnpm --dir apps/desktop eval:check`
   - `pnpm test:gm-core` (includes `scripts/regex-check.ts`)
   - `node packages/ui/scripts/check-imports.mjs`
   - `pnpm typecheck` (includes `icons:check` and `vercel:guard`)
   - `pnpm --dir apps/desktop prepare:runtime` (verifies `runtime.cjs` bundles cleanly)
