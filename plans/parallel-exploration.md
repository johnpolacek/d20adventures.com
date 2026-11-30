# Multi-Hero Exploration Step 3: Parallel Actions & Per-Hero Camera

Goal: in a party of **two or more human heroes** during **exploration Open Spotlight**, actions on **different targets** run in parallel and actions on the **same target** queue. In hosted play, **each player's stage camera follows their own hero**, and **focus moments pull every camera to one shared shot**. Opened 2026-11-30.

**Status:** Building. Slice 1 done (pure rules and lane scheduler). Slice 2 done (`Store.mergeTurn`, `StoryBy.{for,focus}`, `rollRequired.target`, parallel Convex queueing). Slice 3 done: the host passes `TurnLocks` (`ports.locks`: commit mutex plus `TargetLockTable`) and only then does the core take beats in phases with scoped NPC answers (`scopedNpcsFor`, `processScopedNpcAnswer`); local play and the site GM keep one lane. Every hero-beat write merges. The host claims a second job only while the turn is parallel exploration, asks the way out single-flight outside the commit, and caps CLIs at 4 (Codex and Grok one at a time). A clicked NPC counts as addressed for its beat. Needs John to run `! pnpm convex:deploy --yes`, then `pnpm deploy:site`, before the next desktop release, since every write now goes through `mergeTurn`. Slice 4 done: per-player `hostedWork` with "Waiting for …" status, controllable-first actor, kept drafts, interleaved roll matching (`effectAt`, `lastRollByActor`), per-hero relevance (`apps/desktop/src/per-hero-view.ts`) with silent `SYNC_STORY`, the camera anchored on the player's hero, and a `{ phase: "focus" }` shot every player shares. Slice 5 code done: `playtest --parallel`. Waiting on John: `! pnpm convex:deploy --yes`, then `pnpm deploy:site`, then a yes for the live playtests (`kord-open`, `road-trio`, `cargo-nod` with `--parallel`, and `kord-open-order` as the control). Steps 1 and 2 are complete (`7c6cc4ef` — every hero keeps their own beat in Open Spotlight; `8f241176` — focus moments in `packages/gm-core/src/sheet/focus.ts` pull the whole party in).

## Scope & Decisions

- **Only parties of 2+ human heroes in exploration Open Spotlight** are affected. Solo play, 1 human + AI companions, fixed party order (`spotlight: "order"`), and `combat` keep their existing single-lane behavior.
- **Owner decision (camera):** in a hosted game, each player's stage camera follows their own hero, and focus moments pull every camera to one shot.
- **Zero regex on player or model prose** (`AGENTS.md`, `scripts/regex-check.ts`). Target matching, beat ownership, and focus checks use structured IDs only.
- **Write-safety invariant:** *no whole-array `updateTurn({ story, characters })` may execute on the parallel exploration path (or outside the per-turn commit mutex).* Every write reachable from parallel `reply`, `roll`, `skip`, or scoped NPC answers uses `submitReply` or `mergeTurn` inside the commit mutex.
- **Convex deployment:** changes in `convex/` reach production only when John runs `! pnpm convex:deploy --yes`. Keep all Convex changes backwards-compatible with existing turn documents and ship them together in Slice 2.

## Chosen Architecture: Target-Scoped Parallelism + Atomic Turn Merge

We weighed three options:

| Criterion | (a) Parallel reply-LLM, serial commit + NPC | (b) Full merge + concurrent full NPC loops | **(c) Target-scoped parallel + atomic merge (Chosen)** |
|---|---|---|---|
| **Speed (2 heroes, diff targets)** | Est. ~20s for Hero B (only overlaps ~4s hero LLM; NPC answer + `exitMet` stay serial) | Est. ~12–13s for both | **Est. ~12–13s for both** (hero LLMs and scoped NPC answers overlap; to be measured via `--parallel` playtests) |
| **Lost write risk** | Very low | Medium–high (shared char mutations, `reopenNpcs` races) | **Very low** (enforced by no-whole-array-write invariant + commit mutex + target locks + atomic `mergeTurn`) |
| **Size of change** | Small | Large | **Large** (~25 files across 5 slices: `gm-core`, Convex, host worker, CLI sessions, stage UI/camera) |
| **NPC answers** | Clean, sequential | Races on `reopenNpcs`, `answeredUpTo`, lead-NPC fallback, AI PCs | **Clean & parallel**: each beat locks and runs *only* its scoped NPC(s); Step 1's global `reopenNpcs`/`owedAnswer` NPC loop is bypassed on the parallel path |
| **Overlapping rolls** | Blocked unless `canActInTurn` & `StagePlay` unlock | Needs per-hero roll slots + interleaving fix | **Independent per-hero rolls**: Hero A mid-roll never blocks Hero B on another target |
| **Combat mid-beat** | Serialized, caught cleanly | Stale exploration NPCs write after blades come out | **Preempted at commit**: check `inCombat(latest)` before committing reply or NPC answer |
| **Focus moments** | Serialized | Unrelated in-flight beat falsely calls `pullIn`; focus never reopens lanes | **Clean**: exclusive only while gathering (`stillOut > 0`), lanes reopen once gathered; `beatDone` only calls `pullIn` if eligible; beats carry `by.focus` |
| **Ways out (`exitMet`)** | Checked per beat | Can advance turn while another hero is mid-LLM | **Safe**: single-flight `exitMet` runs on a snapshot *outside* the commit lock; only acting on `met === true` acquires the lock; waits for `inFlight.size === 0` and cancels still-queued jobs with a clear message |

### Why Raw (b) Fails Without Target Scoping
1. `reopenNpcs()` (`packages/gm-core/src/sheet/encounter-mode.ts`) resets *every* NPC's slot to `pending`, so two concurrent `processNpcTurnsAfterCurrent` loops race on the same NPCs, can double-answer, or mark another hero's NPC `complete`.
2. `answeredUpTo()` (`packages/gm-core/src/services/npc-turn-service.ts`) scans back to the *last* NPC beat in the whole turn; Dmitri answering Hero A causes Sister Mira to treat Hero B's earlier beat as already answered and skip it.
3. Unaddressed beats both race for the single lead NPC in `npcShouldAct()`, and AI companions can be double-played.
4. `exitMet` + `follow()` can advance the turn while another hero's LLM call is mid-flight (`"This turn has already advanced"`).

---

## Detailed Design

### 1. Parallel Exploration Predicate & Step 1 Separation (`packages/gm-core/src/sheet/encounter-mode.ts`)

Define one shared predicate (ES2021, Convex-safe):

```ts
export function isParallelExploration(turn: ModeTurn, spotlight: SpotlightMode = "open"): boolean {
  if (!isOpenSpotlight(turn, spotlight)) return false
  return turn.characters.filter((c) => isHumanPc(c) && takesTurn(c)).length >= 2
}
```

**Explicit Step 1 mechanics skipped on the parallel path** (so Step 1's global NPC loop never double-answers after scoped answers):
1. **`beatDone` (`adventure.ts`) skips `reopenNpcs()`** when `isParallelExploration` is true. NPCs are never globally reset to `pending` after a hero beat; `beatDone` only applies `focus: pullIn` (when eligible).
2. **`processScopedNpcAnswer` does not use `slotOf(npc).phase === "pending"` as a per-beat gate** and never touches unrelated NPCs' slots. An NPC stays eligible to answer another hero's later beat in the same round directly when addressed or selected as lead.
3. **`owedAnswer` / `selfRunning` / `follow()` (`encounter-mode.ts`, `host.ts`)** when `isParallelExploration` is true:
   - Regular NPCs are **never** returned by `owedAnswer` (they are answered inline by each beat's `processScopedNpcAnswer`).
   - While any human PC is `pending` or `awaiting_roll`: `owedAnswer` returns **only** pending AI companions (`isAiControlledPc`, if any) so an AI companion still acts once per round (when `inFlight.size === 0`) without triggering any regular NPC loop.
   - Once **all** human PCs are `complete`: `follow()` queues one exclusive `continue` job, which runs any remaining pending AI companions and any `proactive` NPC that has not acted yet this round (`!turn.story.some(b => b.by.step === "npc" && b.by.character === npc.id)`), marks remaining NPCs `complete`, and advances the round (`advanceTurn`).
   - Reaction offers (`turn.reaction`) still pause via the exclusive `react` / `continue` path and resume only `turn.reaction.npc`.
4. **Per-hero `canActInTurn(turn, characterId, spotlight)`:**
   - In `combat` or `spotlight === "order"`: unchanged (`findCurrent`).
   - In exploration Open Spotlight: check **this hero's own slot** instead of blocking the whole party on global `awaitingRollActor(turn)`:
     - `slotOf(hero).phase === "awaiting_roll"` → allowed (for `roll`).
     - `slotOf(hero).phase === "pending"` and `takesTurn(hero)` → allowed (for `reply`, `skip`, `suggest`).
   - `awaitingRollActor(turn)` still reports any mid-roll hero so `spotlightActor` / `selfRunning` never advance the round while a hero owes a roll.

### 2. Focus Gathering vs. Settled Focus (`packages/gm-core/src/sheet/focus.ts`, `jobs.ts`)

Step 2 keeps `turn.focus` on the turn for the rest of the encounter so `heldWays()` knows all heroes were gathered before a `focus: true` exit fires. Serializing every action whenever `turn.focus` is defined would therefore serialize the entire remainder of the encounter (e.g. all of `clan-conflict` after Barok's moment).

**Fix — distinguish gathering from settled:**
- Add `isFocusGathering(focus, characters)` in `packages/gm-core/src/sheet/focus.ts`:
  ```ts
  export const isFocusGathering = (focus: Focus | undefined, characters: readonly ModeCharacter[]) =>
    Boolean(focus && stillOut(focus, characters).length > 0)
  ```
- **While gathering (`isFocusGathering === true`):** replies/rolls run in the **`exclusive`** lane so the party converges on the focus moment in clean order.
- **Once gathered (`stillOut.length === 0`):** `turn.focus` remains stored (keeping `heldWays` unlocked), **and parallel target lanes reopen!** Heroes acting on different targets (e.g. Branka → Larya, Milos → Barok, Thalbern → sellswords) run in parallel again; two heroes acting on the same target (e.g. both → Barok) still queue on `npc:barok`.

### 3. Target Lanes & Queueing (`packages/gm-core/src/host/jobs.ts`, `convex/hosting.ts`)

Add a pure, ES2021-safe lane scheduler shared by Convex and the host worker:

- **Concurrency cap:** `MAX_PARALLEL_EXPLORATION = 3` (bounds memory on 8 GB hosts while covering 2–3 player parties).
- **Lane key rules (`jobLaneKey(job, turn)`):**
  - `kind === "continue" | "react"` → **`exclusive`**.
  - Any `reply`/`roll` while `isFocusGathering(turn.focus, turn.characters)` is true → **`exclusive`**.
  - `kind === "reply"` with `target.kind === "exit"` → **`exclusive`** (exits can end the encounter).
  - `kind === "reply"` with clicked `target` (`npc` / `prop` / `place`) → **`${target.kind}:${target.id}`**.
  - `kind === "roll"` → read target from the hero's `rollRequired` (`target`, `attack.target`, or `cast.targets[0]`). Persist optional `target?: ReplyTarget` on `rollRequired` during `submitReply` so skill checks keep their lane key while mid-roll.
  - `kind === "skip"` → fast no-LLM lane (runs inside commit lock; does not block target lanes).
  - `kind === "suggest"` → read-only; no longer blocked by or blocking gameplay jobs.
  - **Untargeted typed `reply` (`target === undefined`) — NO shared `__scene__` lock:**
    - Never regex-parse `job.text`, and **do not** serialize all untargeted replies onto a shared `__scene__` lock (that would serialize typed `"look around"` / `"pray at altar"` / `"refill waterskin"` actions).
    - Claim untargeted replies in parallel (up to `MAX_PARALLEL_EXPLORATION`), run Phase 1 (`writeReply` + `readTurnReply`) in parallel, and in Phase 2 lock **only concrete structured targets** resolved by the model (`line.to`, `action.target`, `reading.target`, `reading.moveTo`, plus any other hero targeted by a buff/heal/rest).
    - If a typed beat names **no** NPC or hotspot (e.g. scanning the crowd), it holds **no** shared scene lock: it commits immediately and only locks a lead NPC if `selectScopedNpcsForBeat` picks one (see §5).
- **`queueJob` (`convex/hosting.ts`):**
  - Keep duplicate protection per `(turnId, kind, characterId)` so double-clicks never enqueue twice.
  - Remove the Open Spotlight cross-hero rejections (`claimed` and `rolling` checks in `queueJob` in `convex/hosting.ts`) so a second human hero's `reply` or `skip` is accepted and queued.
  - Still validate `canActInTurn(turn, job.characterId, adventure.spotlight)`.
- **`selectNextJob` (`packages/gm-core/src/host/jobs.ts`):**
  - Keep the background `paint`/`figure` asset lane unchanged.
  - In parallel exploration mode, claim a queued job when:
    - No `exclusive` gameplay job is `running`,
    - Running gameplay jobs `< MAX_PARALLEL_EXPLORATION`,
    - If the candidate job is `exclusive`, `running` gameplay jobs must be `0`,
    - Candidate's concrete lane key (if any) does not collide with any `running` job's lane key OR with an *earlier* queued job on that same lane key (strict FIFO per target).
- **`recentJobsOf` (`convex/hosting.ts`):**
  - Include `target` in projected job fields so clients can display `"Waiting for Dmitri…"` when queued behind another hero on the same target.

### 4. Atomic `mergeTurn`, `StoryBy.for` & `StoryBy.focus`, and the Write Invariant

1. **Structured beat metadata (`packages/gm-core/src/story/beats.ts`, `convex/story.ts`):**
   ```ts
   export interface StoryBy {
     step: StoryStep
     character?: string
     /** In parallel exploration, the hero this NPC answer belongs to. */
     for?: string
     /** Focus moment id this beat belongs to, so every player's camera & narration follow it (even on replay). */
     focus?: string
   }
   ```
   - Purely optional and backwards-compatible with all saved turns.
   - Any hero beat that starts, targets, or runs during an active focus moment — and any NPC answer to it — stamps `by.focus = focus.id`.
2. **`Store.mergeTurn` (`ports.ts`, `convex/turns.ts`, `apps/desktop/runtime/store.ts`, `lib/gm-server/store.ts`, `lib/host/server.ts`):**
   ```ts
   mergeTurn(args: {
     turnId: string
     appendStory?: StoryBeat[]
     patchCharacters?: Array<{ id: string; character: TurnCharacter }>
     mode?: EncounterMode // one-way escalation: never downgrades "combat" -> "exploration"
     focus?: { set?: Focus | null; pullIn?: string }
     reaction?: PendingReaction | null
     updatedAt?: number
   }): Promise<TurnRecord>
   ```
   - Executes inside one Convex transaction (and synchronously in `LocalStore`): appends `appendStory`, replaces only the listed character IDs in `turn.characters`, escalates `mode` one-way `"exploration" -> "combat"`, and merges `focus` (preserving `pulled` union).
   - Add `"mergeTurn"` to `STORE_OPS` in `lib/host/server.ts` and `remoteStore` in `apps/desktop/runtime/host.ts`.
3. **Audit of all 17 `updateTurn` call sites (enforcing the write-safety invariant):**
   - *Exclusive-only callers (never run concurrently with parallel lanes):*
     - `advanceTurn` (`packages/gm-core/src/orchestration/advance-turn.ts` — setting `nextFocus` on the new turn)
     - `answerReaction`, `setStandingOrders`, and `levelUpHero` (`packages/gm-core/src/orchestration/adventure.ts`)
     - `processAiPcTurn` (`packages/gm-core/src/services/ai-pc-turn-service.ts`)
     - All 6 `updateTurn` calls inside `processNpcTurnsAfterCurrent` (`packages/gm-core/src/services/npc-turn-service.ts` — exit round-end, orphan-reaction clear, unaddressed-NPC skip, `ReactionPending` save, NPC turn patch, dead-character completion), which on the parallel path is invoked only by exclusive `continue`/`react`.
   - *Parallel-reachable callers — ALL converted to `mergeTurn` inside the per-turn commit mutex:*
     - `skip` handler in `runHostJob` (`apps/desktop/runtime/host.ts`) → `mergeTurn` (`patchCharacters: [completedHero]`, `focus: { pullIn }`).
     - `startCombatIfNeeded` (`packages/gm-core/src/orchestration/adventure.ts`) → inside commit mutex on fresh `latest`, writes `mode: "combat"` + rolled initiatives via `mergeTurn`.
     - `beatDone` (`packages/gm-core/src/orchestration/adventure.ts`) → on parallel path skips `reopenNpcs`, calls `mergeTurn({ focus: { pullIn } })` only when eligible.
     - `focusOnTarget` (`packages/gm-core/src/orchestration/adventure.ts`) → `mergeTurn({ focus: { set: started, pullIn: characterId } })` inside commit mutex.
     - `applyReading` (`packages/gm-core/src/services/adventure-turn-reply-service.ts`, both fall-on-move and normal commit paths) → runs synchronously inside commit mutex on fresh `latest`, commits via `mergeTurn` (`appendStory`, `patchCharacters: diffCharacters(before, after)`).
     - `afterHeroTurn` (`packages/gm-core/src/services/legendary-action-service.ts`) → runs synchronously inside commit mutex on fresh `latest`, commits via `mergeTurn`.
     - **`resolveCast` & `resolvePlayerRollResult`** (`packages/gm-core/src/orchestration/adventure.ts`) → both run `resolvePlayerRollNarrativeAndCharacters` outside the lock, then inside the commit mutex compute `addedBeats = resolution.story.slice(baseTurn.story.length)` and `patchCharacters = diffCharacters(baseTurn.characters, resolution.characters)` and commit via `mergeTurn` (never writing whole `resolution.story` or `resolution.characters` arrays!). If any target character was unexpectedly mutated since `baseTurn`, re-read and re-apply deterministic character effects before merging.
     - **`processScopedNpcAnswer`** (`packages/gm-core/src/services/npc-turn-service.ts`) → computes `patchCharacters = diffCharacters(baseTurn.characters, endedCharacters)` and commits via `mergeTurn` inside the commit mutex.
   - *Test enforcement:* in `apps/desktop/runtime/host.test.ts`, wrap the test store to **throw** if any parallel exploration job (`reply`, `roll`, `skip`) ever calls whole-array `updateTurn`.

### 5. Two-Phase Execution, Deadlock-Free Locking & Non-Blocking `exitMet` (`adventure.ts`, `npc-turn-service.ts`, `host.ts`)

**Deadlock-free lock discipline (`TargetLockTable` in `host.ts`):**
- Two lanes can reference overlapping targets (e.g. Branka clicks Dmitri and her `writeReply` also speaks to Sister Mira, while Milos clicks Sister Mira and speaks to Dmitri). Acquiring locks incrementally while already holding another lock would AB-BA deadlock.
- **Rule — atomic all-or-nothing acquisition in canonical sorted order with FIFO fairness:**
  - `TargetLockTable.acquireAll(keys)` deduplicates and sorts `keys` lexicographically, checks availability synchronously in a single JS tick, and either marks **all** keys held at once or enqueues the waiter in a **FIFO waiter queue** (marking no keys held).
  - Waiters are served first-come, first-served: a later arrival for any key overlaps an earlier queued waiter's key set must wait behind it, preventing a multi-lock waiter (e.g. `[dmitri, mira]`) from being starved by single-lock arrivals.
  - **No lane ever acquires a second lock while holding one:**
    - `reply` jobs hold **no** in-memory target lock during Phase 1 (`writeReply` + `readTurnReply`) — Convex's `selectNextJob` already prevents two jobs with the same clicked target from running concurrently.
    - If a `roll` job holds a pre-acquired lock during Phase 1 and Phase 2 discovers additional keys (e.g. a scoped lead NPC), it **releases** its held lock(s) first and then calls `acquireAll(fullKeySet)` atomically.
  - Because no lane holds partial locks while waiting, circular wait is impossible and multi-lock waiters cannot starve.

Each parallel exploration `reply` (and `roll`) runs in 4 phases coordinated by a per-turn commit mutex (strictly fast synchronous/DB operations, <200ms — **never an LLM call**) and `TargetLockTable`:

1. **Phase 1 — Parallel Hero LLM (read-only, no commit lock):**
   - Snapshot `turn` and capture `focusIdAtStart = turn.focus?.id` and `wasFocusGathering = isFocusGathering(turn.focus, turn.characters)`.
   - `reply`: run `writeReply` + `readTurnReply` in `Promise.all` (holding no target lock).
   - `roll` / no-roll `cast`: run `resolvePlayerRollNarrativeAndCharacters` against snapshot (no partial lock held if Phase 2 will need extra keys, or release-and-reacquire atomically via `acquireAll`).
2. **Phase 2 — Serialized Atomic Commit #1 (<200ms, under per-turn commit mutex):**
   - Gather the full set of concrete structured lock keys needed for this beat: `heroId`, clicked `target`, `writeReply` targets (`line.to`, `action.target`), `reading` targets (`target`, `targets`, `bonusTarget`, `bonusTargets`, `moveTo`), any `partyRest` exclusive key, and the candidate scoped NPC ID(s) from `selectScopedNpcsForBeat`.
   - Acquire the full lock set atomically via `TargetLockTable.acquireAll(keys)` **before** entering the commit mutex (releasing any Phase 1 lock first if present).
   - Enter the per-turn commit mutex and re-read `latest = await store.getTurn({ turnId })`.
   - **Preemption guard:** if turn advanced, an exit already closed the round, or `inCombat(latest)` became true while thinking, release locks and abort cleanly without writing (hero stays `pending`, client keeps draft and shows `"Combat broke out — your draft is still here."` or `"The scene is moving on — this action was skipped."`).
   - Stamp `by.focus` on the reply beats if `wasFocusGathering` was true or this beat starts/targets a `focus` target.
   - Commit reply/roll + synchronous rules (`applyReading`, `afterHeroTurn`, `focusOnTarget`, `startCombatIfNeeded`, `beatDone` with `pullIn` only if `focusIdAtStart` was set or this beat started/targeted the focus) via `submitReply` / `mergeTurn`.
   - Re-verify `selectScopedNpcsForBeat` against `latest` (zero LLM calls):
     - Pass **only this hero's just-committed `beat` beats** (not the whole round's `turn.story`) to `npcShouldAct`, preserving Step 1's exact per-beat behavior where *every* unaddressed beat can still receive a lead-NPC answer:
       1. Addressed NPCs (`wasAddressed(npc.id, beat)`) — including `waits` NPCs.
       2. If no NPC was addressed in `beat` and no `proactive` NPC is handling it: pick at most one non-`waits`, non-`silent` lead NPC (preferring one that hasn't spoken in this scene, then hasn't spoken yet this round, then unlocked over currently-locked, then highest initiative).
       3. `proactive` NPCs run at most once per round (either claimed by the first beat if not yet spoken this round, or by `follow()` before round-end) — never redundantly on every parallel hero's beat.
     - If `latest` changed the chosen NPC ID(s) so a new lock key is needed, release all held locks after commit (or before commit if needed) and re-acquire atomically via `acquireAll` before Phase 3.
   - Exit commit mutex. If the hero now has `rollRequired` (`awaiting_roll`) or no NPC was selected, release locks and return — other heroes continue unobstructed.
3. **Phase 3 — Parallel Scoped NPC LLM (read-only, holding only the selected NPC lock(s)):**
   - Run `processScopedNpcAnswer({ turnId, heroId, npcIds, focusId })` which calls `processNpcTurnWithLLM` for only those NPCs.
4. **Phase 4 — Serialized Atomic Commit #2 (<200ms, under per-turn commit mutex):**
   - Enter commit mutex and re-read `latest`.
   - If another lane started `combat` while this peaceful exploration NPC was thinking, drop the stale exploration banter.
   - Diff modified characters against pre-LLM snapshot and commit via `mergeTurn` with `appendStory` beats tagged `{ step: "npc", character: npc.id, for: heroId, ...(focusId ? { focus: focusId } : {}) }`.
   - If the NPC itself started combat (`hadCombatBeat` / `harmedOther`), escalate `mode: "combat"` and roll initiative via `mergeTurn`.
   - Exit commit mutex and release all held locks.
5. **Host worker concurrency, non-blocking `exitMet` & mid-round exit handling (`apps/desktop/runtime/host.ts`):**
   - Dispatch parallelizable jobs (`reply`, `roll`, `skip`, `suggest`) into an `inFlight: Map<string, Promise<void>>` (matching `paint`/`figure`) and immediately loop to `claim()` again.
   - Wake `hostLoop` immediately whenever any `inFlight` job resolves so queued same-target jobs claim with zero poll delay.
   - **Single-flight `exitMet` OUTSIDE the commit mutex:** `exitMet` is an LLM call (2–4s) and must **never** hold the commit mutex. After any beat finishes, if `asked.get(turnId) !== latest.story.length`:
     - If an `exitMet` call is already running for this turn, set `recheckExit = true` and return immediately.
     - Otherwise, snapshot `latest` (recording `snapshotStoryLen = latest.story.length`) and run `exitMet(snapshot)` **outside** the commit mutex.
     - When `exitMet` returns `true` (**still outside the commit mutex!**):
       1. Set `exitPending = true` (immediately stopping `hostLoop` from claiming new `reply`, `skip`, or `roll` jobs for this turn).
       2. **Await `inFlight.size === 0` with NO commit mutex held**, so already-running lanes can finish Phase 2 and Phase 4 without hanging on the mutex or hitting `"This turn has already advanced"`.
       3. **Only after `inFlight.size === 0`**, re-check the fresh turn before closing: if a finishing lane started `combat` (`inCombat(latest)`), clear `exitPending = false`, wake `hostLoop`, and abort the exit close; if the story grew while draining (`latest.story.length !== snapshotStoryLen`), re-run `exitMet` once on the fresh snapshot outside the lock — and if that re-check returns `false` (or throws), clear `exitPending = false`, wake `hostLoop`, and abort the exit close so queued actions resume.
       4. Once confirmed, enter the commit mutex briefly to mark remaining hero slots `complete` via `mergeTurn` and let `follow()` queue the round-advancing `continue`. *(Note: a hero who is `awaiting_roll` when an unheld way out closes the round loses that pending roll, matching today's behavior.)*
     - **Queued jobs when a way out closes the round:** any still-queued (not yet started) `reply`/`skip`/`roll` jobs for that turn are drained/failed with a clear user-facing message (`"The party moved on from this scene before this action ran."`) instead of the misleading `"It is another character's turn."` — keeping the player's draft intact in the UI if needed.
   - **Only run `follow()`** once `inFlight.size === 0` and no `exitMet` is running, so `advanceTurn` never races an active lane.
6. **CLI Concurrency Safety (`apps/desktop/runtime/llm.ts`, `sessions.mjs`):**
   - Cap concurrent CLI processes at `4` on `perProcess` providers (`claude`, `antigravity`).
   - Fix `codex` and `grok` (`localLlm` session `take()` reusing `kept ??= start()`): serialize `ask()` per session (or pool sessions) so concurrent jobs never clobber `this.waiting` / `this.messages`.

---

## Stage Camera & Hosted UI Plan

### 1. Per-Player UI Unblocking (`hosted.ts`, `stage-play.tsx`, `hosted-play.tsx`, `play.tsx`)

1. **Per-hero `busy` (`apps/desktop/src/hosted.ts`):**
   - Update `hostedWork(state, myCharacterIds?)`: in exploration Open Spotlight, `busy` is true only if an exclusive job (`continue`, `react`) OR a job for **one of this player's heroes** is `queued` or `running`.
   - Surface `queuedBehind?: { targetLabel?: string }` when this player's job is `queued` behind another running job on the same target (shows `"Waiting for Dmitri…"`).
   - Pass controlled hero IDs from `components/hosted/hosted-play.tsx` and `apps/desktop/src/play.tsx`.
2. **Controllable-first `actor` (`actor` memo in `apps/desktop/src/stage-play.tsx`):**
   - In Open Spotlight, resolve `actor` from controllable heroes first: `myRolling ?? myPending (pickedHeroId) ?? spotlightActor`. Keep `cameraHeroCastId` anchored on this player's own hero even after their beat is `complete`.
3. **Preserve Player B's draft (`setDraft` reset effect in `apps/desktop/src/stage-play.tsx`):**
   - Remove `liveActor` (`spotlightActor(live, spotlight)?.id`) from the `setDraft("")` effect dependencies; reset draft only on `[live?._id, actor?.id]`. Attach `focusTarget` without erasing an active draft.
4. **Fix interleaved roll/effect matching (`stage-play.tsx`, `moments.ts`):**
   - In `effectAt` (`staged` memo in `apps/desktop/src/stage-play.tsx`): scan forward in `all` for the next `roll` beat with `roll.character === beat.actor` (stopping at the actor's next `reply`).
   - In `storyMoments` (`apps/desktop/src/moments.ts`): replace single `lastRoll` with `lastRollByActor = new Map<string, RollBeat>()`.

### 2. Per-Hero Camera & Shared Focus Shot (`stage-play.tsx`, `playback-machine.ts`, `stage-choreographer.ts`, `director.ts`)

- **Activation:** `perHeroView = isOpenSpotlight(turn, spotlight) && myHeroIds.size > 0 && myHeroIds.size < allHumanHeroIds.size`. Solo play, local multi-hero play (controls all heroes), spectator host (`myHeroIds.size === 0`), fixed `order`, and `combat` keep the shared table camera.
- **Pure, replay-safe beat relevance (`isRelevantParagraph(paragraph, myHeroIds, inCombat)`):**
  - Relevant (drives narration, voice, and camera):
    - `by.step === "intro" | "round"`
    - `inCombat` is true
    - **Any beat in the paragraph has `by.focus` set** (structured, persisted, replay-safe)
    - Any beat references a hero in `myHeroIds` (`by.character`, `by.for`, `speaker`, `to`, `actor`, `target`, `roll.character`, `harm[].target`, `conditions[].target`)
  - Non-relevant (another hero's parallel exploration beat):
    - Still updates 3D `spots`, walks, equipment, and Journal in the background.
    - Pass `relevantIndices` into `playbackReducer`'s `SYNC_STORY` (`apps/desktop/src/playback-machine.ts`): if all newly arrived paragraphs are non-relevant, advance `seen` silently without flipping `"interactive"` → `"reading"`, hiding `PromptCard`, cutting the camera, or starting narrator audio.
- **Shared Focus Moment camera pull (`stage-choreographer.ts`, `director.ts`):**
  - Add `focus?: { key: string; aim: Aim } | null` to `ChoreographySnapshot` (`key = "${turn._id}:${turn.focus.id}"`; `aim = { subject: focusCastId }` for `"npc"`, `{ place: focus.id }` for `"prop" | "exit" | "place"`, or `{ establish }` via `party` for `"way"`).
  - Add `{ phase: "focus"; focusKey: string }` to `CameraPhase`.
  - When `snap.focus` appears or `snap.focus.key` changes, `syncCamera` moves every player's camera to one deterministic shot (seeded by `turn._id`), overriding `"actor"` and `"manual"` once (players can still orbit afterward).

---

## Files Touched (~25 Files)

### Core (`packages/gm-core`)
- `packages/gm-core/src/sheet/encounter-mode.ts` — `isParallelExploration`, per-hero `canActInTurn`, parallel-aware `owedAnswer`
- `packages/gm-core/src/sheet/focus.ts` — `isFocusGathering`
- `packages/gm-core/src/host/jobs.ts` — target lane keys & parallel `selectNextJob`
- `packages/gm-core/src/story/beats.ts` — optional `for?: string` and `focus?: string` on `StoryBy`
- `packages/gm-core/src/validations/roll-requirement-schema.ts` — optional `target?: ReplyTarget` on pending roll requirement
- `packages/gm-core/src/ports.ts` — `Store.mergeTurn`
- `packages/gm-core/src/orchestration/adventure.ts` — two-phase `processTurnReply` / `resolvePlayerRollResult` / `resolveCast`, `mergeTurn` everywhere, `focusIdAtStart` guard, skip `reopenNpcs` on parallel path, combat preemption, scoped NPC handoff
- `packages/gm-core/src/services/adventure-turn-reply-service.ts` — `applyReading` writes via `mergeTurn`
- `packages/gm-core/src/services/legendary-action-service.ts` — `afterHeroTurn` writes via `mergeTurn`
- `packages/gm-core/src/services/npc-turn-service.ts` — `selectScopedNpcsForBeat` (per-beat lead NPC) & `processScopedNpcAnswer` using `mergeTurn` + `by.for` + `by.focus`

### Convex & Store Adapters *(deploy with `! pnpm convex:deploy --yes`)*
- `convex/story.ts` — `for: v.optional(v.string())`, `focus: v.optional(v.string())` on `by`
- `convex/turns.ts` — `mergeTurn` mutation
- `convex/hosting.ts` — parallel `queueJob`, turn/focus-aware `claimJob`, `target` in `recentJobsOf`
- `lib/gm-server/store.ts` — `mergeTurn` binding
- `lib/host/server.ts` — add `"mergeTurn"` to `STORE_OPS`
- `apps/desktop/runtime/store.ts` — `LocalStore.mergeTurn`

### Host Worker, CLI Runtime & Playtest Harness
- `apps/desktop/runtime/host.ts` — concurrent `inFlight` `hostLoop`, per-turn commit mutex, per-target/NPC lock map, `skip` via `mergeTurn`, `follow()` gated on `inFlight.size === 0`
- `apps/desktop/runtime/llm.ts` — process concurrency cap (4) and Codex/Grok per-session serialization/pooling
- `apps/desktop/runtime/game.ts` — wire `mergeTurn` cleanly
- `apps/desktop/scripts/playtest.ts` — **required `--parallel` flag** running multi-hero exploration rounds concurrently through `hostLoop` (against an in-memory store)

### Stage Camera, Playback & Hosted UI
- `apps/desktop/src/hosted.ts` — per-player `hostedWork` + same-target queue status
- `apps/desktop/src/play.tsx` & `components/hosted/hosted-play.tsx` — pass controlled hero IDs to `hostedWork`
- `apps/desktop/src/stage-play.tsx` — controllable-first `actor`, draft preservation, `effectAt` interleaving fix, `by.focus`/`by.for` beat relevance, `focus` snapshot wiring
- `apps/desktop/src/playback-machine.ts` — silent `seen` update for non-relevant background beats
- `apps/desktop/src/moments.ts` — `lastRollByActor` map
- `apps/desktop/src/stage-choreographer.ts` & `packages/stage/src/director.ts` — per-hero idle framing & `{ phase: "focus" }` shared shot

---

## Build Order

Commit and push **each slice on its own** once its checks pass so the ~25-file change lands in small, reviewable, independently revertible commits.

1. **Slice 1 — Pure rules & scheduler (`gm-core`):**
   - Update `encounter-mode.ts` (`isParallelExploration`, per-hero `canActInTurn`, parallel-aware `owedAnswer`), `focus.ts` (`isFocusGathering`), and `jobs.ts` (lane keys without `__scene__` lock, gathering-only focus barrier, parallel `selectNextJob`).
   - Add unit tests in `packages/gm-core/test/sheet/encounter-mode.test.ts`, `focus.test.ts`, and `lib/host/jobs.test.ts`.
   - Run `pnpm --filter @d20/gm-core test`, `pnpm --filter @d20/gm-core check`, `pnpm test:store`. Commit Slice 1.
2. **Slice 2 — Atomic `mergeTurn`, `StoryBy.{for,focus}`, & Convex queueing:**
   - Add `by.for`, `by.focus`, `rollRequired.target`, and `mergeTurn` across `gm-core`, `LocalStore`, `serverStore`, `lib/host/server.ts`, and `convex/` (`story.ts`, `turns.ts`, `hosting.ts`).
   - Run `pnpm test:gm-core` (verifies `convex/` `tsc` + `regex-check.ts`) and `pnpm --filter @d20/desktop test`. Commit Slice 2.
3. **Slice 3 — Two-phase orchestration, scoped NPCs, deadlock-free `hostLoop`, & CLI safety:**
   - Convert all parallel-reachable write sites to `mergeTurn` inside the commit mutex (`adventure.ts`, `adventure-turn-reply-service.ts`, `legendary-action-service.ts`, `host.ts`).
   - Implement `TargetLockTable.acquireAll` (atomic sorted lock acquisition), `selectScopedNpcsForBeat` (per-beat lead NPC), `processScopedNpcAnswer`, single-flight non-blocking `exitMet` + mid-round queued-job cancellation, disable `reopenNpcs` / global NPC `owedAnswer` on the parallel path, implement concurrent `hostLoop` in `host.ts`, and add CLI cap + Codex/Grok session guard in `llm.ts`.
   - Write deferred-promise concurrency tests in `apps/desktop/runtime/host.test.ts` (including the whole-array `updateTurn` throw assertion, AB-BA cross-target deadlock test, and non-blocking `exitMet` test).
   - Run `pnpm test:gm-core`, `pnpm --filter @d20/gm-core test`, `pnpm --filter @d20/desktop test`, `pnpm --filter @d20/desktop check`. Commit Slice 3.
4. **Slice 4 — Hosted UI & Per-Hero / Focus Camera:**
   - Update `hosted.ts`, `hosted-play.tsx`, `play.tsx`, `stage-play.tsx`, `playback-machine.ts`, `moments.ts`, `stage-choreographer.ts`, and `director.ts`.
   - Add unit tests in `apps/desktop/src/playback-machine.test.ts` and `apps/desktop/src/stage-choreographer.test.ts`.
   - Run `pnpm --filter @d20/desktop test`, `pnpm --filter @d20/desktop check`, `pnpm stage:director`. Commit Slice 4.
5. **Slice 5 — Parallel Playtest Harness, Deploy & Live Verification:**
   - Add `--parallel` mode to `apps/desktop/scripts/playtest.ts` (required for live verification of concurrent multi-hero play). Commit Slice 5.
   - Ask John to run `! pnpm convex:deploy --yes` before hosted production testing.
   - Check `apps/desktop/.logs/usage-limit.json` and ask John before running the targeted playtests below.

---

## Verification Plan

### 1. Deterministic Zero-Cost Tests (Run Before Any Live Playtest)
- Standard checks:
  - `pnpm test:gm-core`
  - `pnpm --filter @d20/gm-core test` & `pnpm --filter @d20/gm-core check`
  - `pnpm --filter @d20/desktop test` & `pnpm --filter @d20/desktop check`
  - `pnpm test:store`
  - `pnpm stage:director`
  - `pnpm --dir apps/desktop eval:check`
- New concurrency & camera tests (deferred-promise mock LLMs to force exact interleavings):
  1. **Parallel distinct targets** (`host.test.ts`): Hero A → Dmitri and Hero B → Sister Mira overlap both hero and NPC LLM calls; zero lost beats or character fields; each NPC beat carries `by.for`; whole-array `updateTurn` assertion never fires; `follow()` does not re-run NPCs.
  2. **Same-target FIFO queueing (clicked + typed)** (`jobs.test.ts`, `host.test.ts`): clicked same-target queues at `selectNextJob`; typed replies that resolve to the same structured NPC converge at the Phase 2 target lock; typed untargeted `"look around"` beats with no shared target run in parallel without blocking each other.
  3. **Per-beat lead NPC preserved** (`host.test.ts`): two unaddressed beats in the same round can both receive lead-NPC answers without racing on the same NPC.
  4. **Overlapping roll + reply** (`encounter-mode.test.ts`, `host.test.ts`): Hero A gets `awaiting_roll` while Hero B acts and receives an NPC answer; Hero A's roll resolution commits via `mergeTurn` without clobbering Hero B; round waits for Hero A's roll before advancing.
  5. **Combat mid-beat** (`host.test.ts`): Hero A attacks while Hero B's peaceful reply is in flight → Hero B aborts before commit (draft preserved) or B's exploration NPC chatter is dropped; combat initiative stays intact.
  6. **Focus gathering & reopening** (`host.test.ts`, `focus.test.ts`): Hero A hits `focus: true` NPC while Hero B is mid-beat on a prop → Hero B is *not* falsely marked `pulled`; while `stillOut > 0`, lanes serialize and beats carry `by.focus`; once all heroes are pulled in (`stillOut === 0`), parallel lanes reopen while `turn.focus` stays set for `heldWays`.
  7. **Cross-target AB-BA deadlock freedom** (`host.test.ts`): Branka clicks Dmitri and her beats also address Sister Mira, while Milos clicks Sister Mira and his beats also address Dmitri → `TargetLockTable.acquireAll` resolves both cleanly without deadlocking (including when a `roll` releases-and-reacquires).
  8. **Non-blocking `exitMet`, drain-before-lock, & mid-round queued jobs** (`host.test.ts`): while a slow `exitMet` LLM call is in flight, Hero B's commit completes immediately without waiting on `exitMet`; when `exitMet` returns `true` while Hero B is still in flight, draining `inFlight` happens with **no commit mutex held** (so Hero B finishes without hanging), the closer re-checks the turn before closing (aborting the exit if Hero B started combat), and any still-queued jobs fail with `"The party moved on from this scene before this action ran."` instead of `"It is another character's turn."`.
  9. **Per-hero camera & focus pull** (`playback-machine.test.ts`, `stage-choreographer.test.ts`): Player B stays `"interactive"` framed on Hero B when Hero A's non-focus beat arrives (while Hero A's 3D walk runs); a new focus pulls every player (including out of `"manual"` orbit) to the same shot; `by.focus` keeps focus beats shared even on replay; interleaved `A reply -> B reply -> A roll` matches A's FX to A's roll.

### 2. Targeted Live-Model Playtests (Check `usage-limit.json` & Ask John First)
Requires `--parallel` in `apps/desktop/scripts/playtest.ts` so multi-hero exploration rounds actually dispatch concurrently through `hostLoop` instead of one action at a time.

Plans in `apps/desktop/scripts/playtest-plans.json`:
- **`kord-open --parallel`** *(primary)* — 3 human heroes in Open Spotlight: split typed targets at Harvest Square, `focus: true` gathering & lane reopening at `clan-conflict` (Barok & Larya), and `the-dragonbone-inn` (verify in the trace whether the three typed Bram lines emit structured `bram` targets and converge at the Phase 2 lock; add a clicked-target plan or case if needed to also exercise Phase 0 `selectNextJob` queueing live).
- **`road-trio --parallel`** *(primary)* — 3 human heroes in pure exploration (`well-met` + `the-fortune-teller`), splitting across Sister Mira, Dmitri, the spring, and Borina; compare wall-clock timing against sequential `road-trio`.
- **`kord-open-order`** *(control)* — same 3 heroes with `spotlight: "order"`, verifying fixed party order remains strictly sequential.
- **`cargo-nod --parallel`** *(combat/exploration mix)* — 3 human heroes transitioning between combat and exploration.
