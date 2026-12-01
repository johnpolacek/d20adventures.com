# Post-Audit Bug Sweep & Follow-Up State Machines

Result of the 2026-11-30 re-audit and adversarial review. Rather than bundling ~70 small fixes under one giant "Round 2" banner, this plan splits into three tracks:

1. **Hotfix (ship & deploy immediately):** Convex `storyValidator` `sound` field (`H1`).
2. **Track A — Bug-Fix & GPU-Disposal Sweep:** Verified Phase 0 fixes (`A1`), verify-first GPU/stage disposal fixes (`A2`), and verify-first high-impact runtime/gameplay bugs (`A3`). Grab-bag UI races with no report from play are cut.
3. **Track B — The Two Real Follow-Up State Machines:**
   - **Machine 1:** Unified actor standing + explicit `TurnPhase` (`packages/gm-core`), verified with unit tests + `eval:check` + one targeted `--parallel` playtest (`--runs 1`).
   - **Machine 2:** Cancellable `NarratorEngine` + working `onStalled` transition + scoped `useHostedVoice` (`packages/ui/src/sound/`, `apps/desktop/src/hosted-voice.ts`).

**Status:** Hotfix `H1` deployed (`516e1605`) and Track `A1` landed (`3eda9c8e` to `1fda8219`: `A1.1` `3eda9c8e`, `A1.2` `530e1def`, `A1.3` `dc558ec4`, `A1.4` `001438f7`, `A1.5` `2bd04157`, `A1.6` `a5b96cd4`, `A1.7` `1fda8219`). Later items (`A2`, `A3`, `Track B`) verify-first.

## Design Principles & Constraints

- **Same house style, zero new dependencies.** Plain TypeScript discriminated unions, exhaustive `switch` statements, pure transition helpers, React `useReducer`, and `AbortController`. No XState or external libraries.
- **Prove before fixing.** Every item outside `H1` and `A1` must have a confirmed code trace and failing test (or live repro) before any fix lands.
- **Keep persisted data backwards-compatible.** Never bump desktop save `version` from `1`. Keep new Convex fields optional and backwards-compatible with deployed clients.
- **One fix-group or machine per commit.** Keep typechecks and tests green after each commit on `main`.
- **Respect package & runtime boundaries:**
  - `packages/gm-core`: no Next/Clerk/Convex imports; no unapproved regexes (`scripts/regex-check.ts`).
  - **Convex ES2021 boundary:** Files imported transitively from `convex/` must pull zero SRD/Zod runtime schemas.
  - `packages/ui`: no Next/Clerk/Convex/site imports (`node packages/ui/scripts/check-imports.mjs`); preserve `animationend` exit contracts.
  - Never edit `convex/_generated/`. Any `convex/` change requires John to run `! pnpm convex:deploy --yes`.

---

## Hotfix H1: Convex `storyValidator` Missing `sound` (Verified — Ship & Deploy Now)

| # | Target | Verified Bug | Concrete Fix |
| :--- | :--- | :--- | :--- |
| **H1** | `convex/story.ts:25-40` | `authoredStory` and `cleanStory` emit `sound` on `narration` and `action` beats (e.g. Covert Cargo `overboard.md`), and the LLM prompt asks for it, but `convex/story.ts` omits `sound` → `ArgumentValidationError` on write. *(Dropped the `storySchema` `by.for`/`by.focus` edit—`storySchema` is unused.)* | Import `SOUNDS` from `../packages/gm-core/src/story/beats` and add `sound: v.optional(oneOf(SOUNDS))` to both `narration` and `action` objects in `convex/story.ts`. Commit, push, and ask John to run `! pnpm convex:deploy --yes`. |

---

## Track A: Bug-Fix & GPU-Disposal Sweep

### A1. Verified Phase 0 Fixes (Checked Against Code)

| # | Target | Verified Bug | Concrete Fix |
| :--- | :--- | :--- | :--- |
| **A1.1** | `apps/desktop/runtime/llm.ts:16-29` | `limiter()` decrements `active--` before `waiting.shift()?.()` resumes on a microtask; a new caller can take the freed slot before the queued caller wakes, running `active === 2` on a shared `CodexSession`/`AcpSession`. | Transfer slot ownership synchronously on release: when `waiting.length > 0`, invoke `waiting.shift()!()` without decrementing `active`; only increment `active++` on the immediate fast path. |
| **A1.2** | `components/adventure/use-turn-driver.ts:68-80` | `triggeredActorRef.current = phase.actorKey` is never cleared on `.catch()`, permanently wedging NPC turns after a single transient error. | Clear `triggeredActorRef.current = null` in `.catch()` with a bounded retry backoff and unmount `cancelled` guard. |
| **A1.3** | `components/adventure/storyview/use-storyview-player.ts:253-268` | `speed` (and `slides`) are in the playback `useEffect` deps; toggling speed restarts the audio segment from `0:00` instead of adjusting `playbackRate` mid-segment. | Read `speed` via ref inside the playback effect and key the effect on stable `(playing, segmentId, segmentAudioUrl, nextAudioUrl)`. |
| **A1.4** | `packages/ui/src/stage/narration.tsx:230-289, 375-385` | Clicking `Return to Now`, `Next paragraph`, or `Skip to the End` after stepping back leaves `stayed === true`, silently freezing live auto-advance while hiding the `"Paused"` indicator. | Clear `setStayed(false)` on `onNow`, `onNext`, and `onSkip`; drive the held indicator from `held`; resume when clicking paragraph text while `stayed && !paused`. |
| **A1.5** | `apps/desktop/src/stage-play.tsx:785-812` | The `leaving` `useEffect` runs while `stage === null`, recording `out: new Set()`. Once `stage` builds, every already-dead NPC looks `fresh` and stands alive until the last paragraph. | Guard the `leaving` `useEffect` with `if (!stage) return`. |
| **A1.6** | `components/heroes/new-hero.tsx:156-168`, `components/adventure/start-adventure-button.tsx:23-32` | Hosted `requestSeat` error shows `toast.error` then falls through to `window.location.replace()`, wiping the toast. `StartAdventureButton` has no `try/catch/finally` and locks on `"Starting…"` on throw. | `return` early on `if (error)` in `NewHero.onSave`; wrap `StartAdventureButton` in `try/catch` resetting `isStarting` (ignoring Next.js `NEXT_REDIRECT`). |
| **A1.7** | `packages/ui/src/stage/stage-hotspots.tsx:47-72` | Unconditional `setCoords(next)` on every `requestAnimationFrame` while `revealed` or `hoveredKey` is active (60 fps React re-renders even when static); stale `pillHovered`. | Only update React state when rounded `(x, y)` or key set changes (or mutate DOM transforms in rAF like `Bubbles`), and clear `pillHovered` when its key leaves `items`. |

### A2. GPU & Stage Lifecycle Disposal Fixes (Verify-First)

Not yet independently verified—confirm each trace (and reproduce `A2.1` in `/dev/stage`) before committing:
- **`A2.1` (`packages/stage/src/spell-vfx.ts:1749-1808`, plausible — confirm in `/dev/stage` first):** `createShardBurst()` shares `sharedShardBase.attributes.position/normal` by reference; calling `geo.dispose()` may delete the shared VBOs backing `sharedShardBase` (`createCrystalLance`) and concurrent bursts. If reproduced, detach shared attributes before `geo.dispose()` or clone them per burst.
- **`A2.2` (`packages/stage/src/figures/models.ts:704-715`, `hold.ts:253-331`, unverified — check first):** When a bow is kept ready (`m.ready === "Shoot"`), finishing a `"Shoot"` clip keeps `showing === m.shown === "Shoot"`, so `wield().show()` never runs and `aimed` may stay cached into `rest()`. Verify with a unit test / `/dev/stage` before patching.
- **`A2.3` (`packages/stage/src/render/pipeline.ts:135-175`):** Dispose `OutputPass` and stub `DepthTexture(1, 1)` in `Pipeline.dispose()`.
- **`A2.4` (`packages/stage/src/figures/models.ts:252-278`):** Dispose all PBR texture maps (`normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`, `aoMap`) in `disposeScene()` and dispose `new RoomEnvironment()` after `pmrem.fromScene(...)`.
- **`A2.5` (`packages/stage/src/render/painted.ts:227-250`):** Dispose already-loaded sibling textures when `Painted.load()` partially fails or aborts.
- **`A2.6` (`packages/stage/src/stage.ts:1960-1989` & `effects.ts:166-228`):** Track and clear `Stage.effect()` windup `setTimeout` on `dispose()`, and guard `Effects.add()` with `disposed` + `this.soft = null`.
- **`A2.7` (`components/wiki-adventures/studio/studio-3d-viewers.tsx:160-283`):** Dispose `renderer`, `pmrem`, and `envTex` inside `catch` if `loader.loadAsync()` rejects.

### A3. High-Impact Runtime & Gameplay Bugs (Verify-First)

Each item below needs a confirmed code trace and failing regression test before fixing:
1. **Staggered parallel exploration host wakeup & exit shutdown (`apps/desktop/runtime/host.ts:537-672`, `host-main.ts`):** Wire external wake signals (`followQueue` `wakeUp()` + stdin + shutdown) into `settle()` so Hero B's beat claims immediately while Hero A is in flight; guard `checkExit()` with `if (opts.stopped()) break` after `drained()`.
2. **Concurrent `paint` scratch collision & shutdown tracking (`host.ts:689-720`, `host-main.ts:84-93`, `paint.ts:64`):** Use per-job `join(scratch, "paint", job._id)` directories and await tracked `paint`/`figure` tasks (after aborting `stopController`) before `rmSync(scratch)`.
3. **CLI `close()` 120 s hang (`apps/desktop/runtime/cli.mjs:205-207`, `sessions.mjs:237-239`, `rpc.mjs:25-28`):** Reject in-flight `pending`/`waiting` promises and clear 120 s timers inside `close()` so shutdown doesn't leave callers hanging for 2 minutes.
4. **Weapon poison coating lifecycle & merchant/buyback bugs (`poisons.ts`, `inventory.ts`, `merchants.ts`, `orchestration/adventure.ts`, `ai-pc-turn-service.ts`, `lib/host/server.ts`):**
   - Pass `order: turn.order` in `resolveCast`, `resolvePlayerRollResult`, and `processAiPcTurn`; expire coatings on round end/rest and strip on adventure end; clear coating in `unequipWeapon`; check owned ammo before coating.
   - Verify dead/absent/hostile merchant checks, haggle disadvantage requiring `second`, and buyback preserving base item value and `samePackEntry` stacking.
   - **Short-term rule for in-combat shield/poison action cost (deferred rules feature):** Heroes' turns do not yet store whether their Action or Bonus Action was spent; adding that tracking is a separate rules/save feature (defer to `plans/srd-rules.md`). Short-term: do **not** flip `isComplete: true` and do **not** add turn-action persistence here—leave out-of-combat behavior intact and leave in-combat shield/poison action-spending enforcement as a tracked limitation in `plans/srd-rules.md` (or reject in-combat deterministic `toggleShield`/`coatWeapon` if John prefers strictness before action tracking lands).
5. **Round-end ordering, `exitMet` conditions, `yielded`/`master`, AI PC `worldState`, and Legendary `afterHarm` (`advance-turn.ts`, `exit-check-service.ts`, `sides.ts`, `wiki-adventures/characters.ts`, `npc-turn-service.ts`, `ai-pc-turn-service.ts`, `legendary-action-service.ts`):**
   - Compute `foesStand` and `isFinalEncounter` from post-`roundTurns`/post-yield characters in `advance-turn.ts`.
   - Filter `exitMet` open transitions by `evaluateCondition(worldState, way.requires)`.
   - Respect `character.yielded` via `sideOf(c)` in `sides.ts`, and preserve `was.yielded`/`was.master` on transition in `buildLocalWikiTurnCharacters`.
   - Pass `worldState: adventure.worldState` into `processAiPcTurn` and trigger `enterCombat` when an AI companion initiates combat.
   - Run `afterHarm` after `legendaryAfterTurn` damages a pending hero.
6. **Parallel-exploration playback & focus camera (`playback-machine.ts:248-302`, `stage-choreographer.ts:504-530, 764-776`):** Filter irrelevant paragraphs in `"reading"` and mixed batches; give `CameraPhase` `"focus"` a hold window so TTS `sync()` doesn't cancel the 2600 ms focus shot; clear `prowlingKey` on entrance abort.
7. **Hosted job queue, `mergeTurn`/`submitReply` current-turn guards & `commitGearAndPack` concurrency (`convex/hosting.ts`, `convex/turns.ts`, `convex/adventure.ts`, `packages/gm-core/src/host/jobs.ts`):** Batch all remaining `convex/` changes for one `! pnpm convex:deploy --yes`: reject `queueJob` on completed adventures, prevent conflicting per-hero jobs, prune stale-turn jobs in `claimJob`, block `suggest` during `exclusiveRunning`, verify `adventure.currentTurnId === turnId` + active adventure in `mergeTurn` and `submitReply`, and add an optional optimistic concurrency check to `commitGearAndPack`.

**Verification for Track A:**
- `pnpm test:gm-core && pnpm --filter @d20/gm-core test && pnpm --filter @d20/gm-core check`
- `pnpm --filter @d20/desktop test && pnpm --filter @d20/desktop check`
- `pnpm --filter @d20/stage check && pnpm --filter @d20/stage test`
- `pnpm --filter @d20/ui check && pnpm --filter @d20/ui test`
- `pnpm typecheck && pnpm test:store`

---

## Track B: The Two Follow-Up State Machines

### Machine 1: Unified Actor Standing & Explicit `TurnPhase` (`packages/gm-core`)

*Highest-risk work in the plan because it determines whose turn it is across combat, Open Spotlight, parallel exploration, focus moments, and reactions.*

- **Files:** `packages/gm-core/src/utils/turn-actors.ts`, `packages/gm-core/src/sheet/encounter-mode.ts`, `packages/gm-core/src/sheet/focus.ts`, `packages/gm-core/src/orchestration/adventure.ts`, `packages/gm-core/src/orchestration/advance-turn.ts`, `packages/gm-core/src/services/npc-turn-service.ts`.
- **Prerequisites before editing:**
  - Verify whether any caller lets a `fled` hero reach `takesTurn` unguarded before changing `takesTurn` (if so, add a regression test first).
  - Verify `TurnPhase` precedence with dying heroes' Death Saving Throws (`rollRequired.deathSave`) and mid-roll AI PCs (`hasPendingAutonomousAction`).
- **Design:**
  1. **Single Convex-safe standing module:** Reuse `turn-actors.ts` (already schema-free—only imports `slotOf` and `type { RollRequirement }`) from `encounter-mode.ts` and `focus.ts`, deleting the duplicated predicate copies. Fix `focus.ts` `standing()` to exclude `isAway(c)` and `isIncapacitated(c)`. Pass `focus: nextFocus` directly into `createTurn` in `commitWikiTurnAdvance` instead of patching after S3 writes.
  2. **Explicit `TurnPhase` union in `encounter-mode.ts`:**
     ```ts
     export type TurnPhase<C extends ModeCharacter = ModeCharacter> =
       | { kind: "awaiting_reaction"; npcId: string; status: "offered" | "answered" | "expired" }
       | { kind: "awaiting_roll"; actor: C }
       | { kind: "combat_actor"; actor: C }
       | { kind: "exploration_owed"; actor: C }
       | { kind: "exploration_open"; heroes: C[]; parallel: boolean; gathering: boolean }
       | { kind: "round_complete" }
     ```
     - **Exploration → Combat mid-roll:** Prioritizes a mid-roll instigator (`awaiting_roll`) over higher-initiative pending NPCs in combat, and `enterCombat()` reopens NPCs who completed an exploration beat earlier in the round so they take Round 1 combat turns.
     - **Parallel exploration reaction resume:** When `turn.reaction.status === "answered"` (or expired), `TurnPhase` resolves to `awaiting_reaction` even with `scoped: true` and other heroes still pending, unblocking `processNpcTurnsAfterCurrent` and hosted `react`.
- **Verification:**
  - `pnpm test:gm-core && pnpm --filter @d20/gm-core test && pnpm --filter @d20/gm-core check`
  - `pnpm test:store` and wiki bridge tests.
  - `pnpm --dir apps/desktop eval:check` (zero model calls).
  - **One targeted `--parallel` playtest at `--runs 1`** (`pnpm --dir apps/desktop playtest <plan> --parallel`, asking John via usage-gate first) to exercise turn ordering, Open Spotlight, focus moments, exploration → combat transition, and parallel reactions. *(Dropped `check-probe`—it tests GM check rulings, not whose turn it is.)*

### Machine 2: Cancellable `NarratorEngine` & Scoped `useHostedVoice`

- **Files:** `packages/ui/src/sound/narrator.ts`, `packages/ui/src/sound/narrator-hosted.ts`, `packages/ui/src/sound/narrator.test.ts`, `apps/desktop/src/hosted-voice.ts`, `components/hosted/hosted-play.tsx`, `components/adventure/turn-sound.tsx`.
- **Design:**
  1. **Fix `createSpeaking()` dead `onStalled` path (`narrator.ts`, verified):** Introduce an explicit `{ kind: "stalling" }` phase when sentence 0 hits `late` before `hasSpokenOnce()`, keeping `stalledTimer` and `m`'s rejection callback alive instead of synchronously breaking to `stop()` and cancelling `stalledTimer`. Update `narrator.test.ts:115-130` (which currently asserts the broken `stalledCalls === 0` behavior) to verify `onStalled` fires on stall timeout and rejection.
  2. **Thread `AbortSignal` into `NarratorEngine.say(text, voice, signal)` (`narrator.ts`, `narrator-hosted.ts`, verify-first):** Cancel `fetch` and the 1 s retry `wait()` immediately on skip, stop, mute, or unmount so leaving a hosted turn never leaves 60 s 404 poll loops running.
  3. **Safe engine switching (`narrator.ts`, `hosted-play.tsx`, `turn-sound.tsx`, verify-first):** Make `setNarratorEngine()` bump a generation counter (invalidating in-flight `warmNarrator()`), clear `clips`, reset `spokeOnce`, and notify `listeners`; manage hosted vs. browser engine ownership in a mount/unmount effect rather than render-time `narratorFor`.
  4. **Scoped `useHostedVoice` queue (`apps/desktop/src/hosted-voice.ts`, verify-first):** Replace the uncancellable module-global `queue` with a generation/`AbortController`-scoped queue keyed by `(adventureId, turnId, voice)` so voice changes, turn advances, and Home exits cancel stale Kokoro TTS + serial `link-main.ts` uploads immediately.
- **Verification:**
  - `pnpm --filter @d20/ui check && pnpm --filter @d20/ui test`
  - `pnpm --filter @d20/desktop check && pnpm --filter @d20/desktop test`
  - `pnpm typecheck`
  - Unit tests covering `onStalled` firing after `late`, `hostedNarrator` abort cancellation, and `setNarratorEngine` listener notification + cache reset.

---

## Disposition of Cut & Deferred Audit Items

Every item from the 2026-11-30 re-audit not in `H1` / `A1`–`A3` / `Track B` is explicitly accounted for here:

| Audit Item | Disposition | Reason |
| :--- | :--- | :--- |
| `storySchema` `by.for`/`by.focus` (`beats.ts:129`) | **Cut** | `storySchema` is unused dead code. |
| `LookControls.up()` `releasePointerCapture` (`look.ts:99-103`) | **Cut** | Releasing capture on an active pointer is a no-op, not a throw; revisit only if reproduced in a browser. |
| `WorldState` `parentAdventureId` carryover (`convex/adventure.ts:53-55`) | **Deferred** | No caller passes `parentAdventureId` today; fix when campaign carryover ships. |
| In-combat shield / poison Action & Bonus Action spending (`inventory.ts`, `poisons.ts`) | **Deferred** | Heroes' turns don't store per-turn Action/Bonus Action usage yet; track as a rules/save feature in `plans/srd-rules.md`. |
| Duplicate `followQueue` subscription guard (`apps/desktop/runtime/host-watch.ts`) | **Deferred** | No report from play; fold in only if encountered while wiring `A3.1` wakeup. |
| `Models` full pose/weapon/prop state-machine extraction (`packages/stage/src/figures/models.ts`) | **Deferred** | Too broad without a concrete bug beyond `A2.2` and `A2.4`. |
| Director melee/beam/burst `phase: "land"`, `HandPropCoordinator` fallback cut, `Stage.follow()`/`keepLensClear()` orbit checks, `hoverHalo` desyncs, `Standees.head()` `y`, sling `motion === false`, `QueueLoop.dispose()` | **Deferred** | Stage edge cases with no report from play; fix only if reproduced in `/dev/stage` or playthroughs. |
| Desktop & Web UI grab-bag races (`play.tsx`, `hosted.ts`, `hero-creator.tsx`, `hosted-lobby.tsx`, `account.tsx`, `new-game.tsx`, `pages.tsx`, `files-scheduler.ts`, `hosted-play.tsx`, `adventure-lobby.tsx`, `lobby-figure-picker.tsx`, `use-turn-actions.ts`, `TurnContext.tsx`, `game-chat.tsx`, `adventure-home-content.tsx`, `character-card.tsx`, `magic-items.tsx`, `merchant-sheet.tsx`) | **Deferred** | Low-signal UI races with no report from play; fix individually only when reproduced. |
