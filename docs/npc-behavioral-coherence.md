# NPC Behavioral Coherence — Architecture, Evaluation & Remaining Limitations

This document records the architecture audit, evidence-backed improvements, permanent regression coverage, Stage presentation recommendations, and remaining limitations from the NPC Behavioral Coherence investigation (using *Covert Cargo* as the primary regression case across all adventures).

---

## 1. Root Causes Identified in the Narrative Pipeline

Auditing `packages/gm-core/src/`, `apps/desktop/runtime/`, and 121 saved playthroughs (1,163 turns, 695 hero roll outcomes) identified seven structural causes behind multi-reaction NPC chatter, abrupt pivots, and apparent incoherence:

1. **Premature NPC dialogue in roll outcomes (`packages/gm-core/src/services/adventure-roll-result-service.ts`):** `buildRollOutcomePrompt` previously instructed the GM to `"ALWAYS generate narrative if NPCs are present"` and invited NPC spoken lines on every roll without knowing which NPCs still had turns ahead. In saved traces, 20.3% of roll outcomes (and 75% in the Covert Cargo baseline) put spoken dialogue into NPC mouths, causing roll+turn double-confrontations when the same NPC then took its own turn.
2. **Open Spotlight roll+turn overlap & parallel exit chasing (`packages/gm-core/src/sheet/encounter-mode.ts`, `packages/gm-core/src/services/npc-turn-service.ts`):** `npcShouldAct` ignored whether an NPC had already spoken inside `step === "roll"`, ignored which NPC physically noticed a roll outcome (`step === "roll"` action), and `selectScopedNpcsForBeat` fired unaddressed fallback NPCs even when heroes clicked an `exit` hotspot.
3. **Per-NPC blind spots across steps & multi-hero truncation (`packages/gm-core/src/services/npc-turn-generation-service.ts`, `npc-turn-service.ts`):** `npcEarlierTurns` and `answeringNote` filtered only `by.step === "npc"` (missing everything the NPC said/did in `step === "roll"` or `"round"`), `buildNpcActionContext` sliced `Recent Narrative` to `.slice(-6)` (cutting off earlier hero beats in 3-hero rounds), and live `npc-turn-service.ts` call sites omitted `worldState` (dropping attitudes, companion approval bands, and cross-scene `npcGoals`).
4. **Same-set encounter transition amnesia (`packages/gm-core/src/story/scene-state.ts`, `npc-turn-service.ts`):** `sceneTurnsOf`, `npcEarlierTurns`, and `npcPreviousRound` hard-stopped on `t.encounterId !== current.encounterId` even on continuous same-set beat changes (`the-shipment` → `the-disturbance` → `the-transaction`), erasing prior-round accusations and unresolved conversations.
5. **Unresolved non-roll inspections on early interruption transitions (`packages/gm-core/src/wiki-adventures/runtime-context.ts`):** When a later hero's failed Stealth triggered an encounter transition before NPCs acted, round-end narration could return `[]` and leave an earlier hero's plain factual inspection unanswered.
6. **Multi-recipient paragraph collapsing & distant banter (`packages/gm-core/src/story/render.ts`, `packages/gm-core/src/story/banter.ts`):** `storyParagraphs` merged consecutive lines by the same speaker even when `to`/`alsoTo` changed recipients; `planPartyBanter` allowed casual banter between companions separated by > 20 feet across a floor plan (e.g., opposite riverbanks).
7. **Stage UI presentation attribution gaps (documented separately in Section 5 below).**

---

## 2. Implemented Improvements (No Special-Casing, Zero Extra Model Calls, Zero New Regexes)

All improvements live in shared GM core logic (`packages/gm-core/src/`) using structured `StoryBeat` fields and authoritative game state only (verified by `scripts/regex-check.ts`):

- **Clear roll-outcome vs. NPC-turn ownership (`adventure-roll-result-service.ts`, `adventure.ts`):**
  - `resolvePlayerRollNarrativeAndCharacters` passes `upcomingNpcs` (living non-silent NPCs still able to act), `isSocialCheck` (`persuasion`, `deception`, `intimidation`, `performance`), and a same-set `previousRound` tail to `buildRollOutcomePrompt`.
  - Non-social roll outcomes narrate immediate physical, sensory, or mechanical consequences (and at most a brief involuntary physical notice) while leaving spoken lines, searches, confrontations, and tactical decisions to each NPC's own turn. Social checks retain optional brief immediate spoken answers.
- **Physical roll-notice handoff & anti-double-reaction (`encounter-mode.ts`, `npc-turn-service.ts`):**
  - `npcShouldAct` skips an immediate duplicate exploration turn if the NPC already spoke inside `step === "roll"` on `storySince`, and suppresses unaddressed bystanders when another NPC already answered in a roll outcome.
  - `noticedInRoll(npcId, storySince)` gives the immediate exploration follow-up turn to the specific NPC whose head turned or weapon shifted in a roll outcome (`step === "roll"` `action`), rather than letting a higher-initiative bystander elsewhere steal the spotlight.
  - `selectScopedNpcsForBeat` skips the unaddressed fallback lead NPC when `clickedKind === "exit"` (while still honoring explicitly addressed or `proactive` NPCs).
- **Continuous same-set memory & structured per-NPC event awareness (`scene-state.ts`, `npc-turn-service.ts`, `npc-turn-generation-service.ts`):**
  - `sameSetPredicate(encounters, encounterId)` bridges consecutive encounters sharing `locationId` with no `rest` across `sceneTurnsOf`, `npcEarlierTurns`, `npcPreviousRound`, and `assembleGameplayContextPacket` (resetting cleanly on location changes, rests, or return visits).
  - `isNpcOwnBeat(beat, npcId)` tracks every non-intro speech/action beat across `npc`, `roll`, and `round` steps for `npcEarlierTurns`, `answeringNote`, `spokeThisRound`, and `npcSituationalAwareness`.
  - `npcSituationalAwareness(turn, npc)` derives a compact, deterministic, privacy-filtered (`characterStory`) summary of what the NPC already said/did this round plus visible developments since its last beat — delivering structured event awareness from existing `StoryBeat`s without adding new database fields or extra LLM calls.
  - Wired `adventure.worldState` into both live `processNpcTurnWithLLM` call sites and surfaced `worldState.attitudes[npc.id]`. Widened `Recent Narrative` from 6 to 12 blocks.
  - Refined `buildNpcActionPrompt` with concise addressee clarity (never switch addressees mid-line), explicit priority-shift continuity, and targeted restraint when redundant (while preserving active NPC initiative).
- **Unseen-watcher privacy, paragraph recipient splitting, spatial banter range & transition inspection fallback:**
  - `story/prompt.ts` & `narrative-generation-service.ts`: Clarified that `"private": true` unseen-watcher actions omit `"to"` so watched NPCs are not alerted or awakened.
  - `story/render.ts`: `storyParagraphs` keeps consecutive lines by the same speaker separate whenever `to`/`alsoTo` recipients differ.
  - `story/banter.ts`: `planPartyBanter` enforces `BANTER_MAX_DISTANCE_FEET = 20` when characters have floor positions.
  - `wiki-adventures/runtime-context.ts`: Round-end transition prompt briefly settles any unanswered unrolled hero inspection from GM notes before stopping at the next encounter's intro.

---

## 3. Permanent Regression Coverage

Integrated directly into existing evaluation suites (preserving frozen `bench-v1` and `bench-v2` controls):

- **Deterministic unit tests (`packages/gm-core/test/story/npc-coherence.test.ts`):** Verifies same-set continuity & private filtering, `npcSituationalAwareness`, roll-outcome dialogue deferral vs. social checks, `npcShouldAct` anti-double-reaction & `noticedInRoll`, `selectScopedNpcsForBeat` exit handling, `storyParagraphs` multi-recipient splitting, and `planPartyBanter` spatial proximity.
- **Structured coherence telemetry (`apps/desktop/scripts/eval-reliability.ts`, `playtest.ts`):** `coherenceMetricsOf(turns)` reports `rollNpcLines`, `rollNpcActions`, `sameNpcRollAndTurn`, `npcMultiCallTurns`, `silentNpcTurns`, and `unaddressedMultiPartyLines` on every playtest summary with zero model calls.
- **20 `coherence-*` micro-probes (`apps/desktop/scripts/check-probes.json`):** Cover Covert Cargo roll restraint, same-set memory, dual-stealth resumption, one detected / one hidden, two addressing one NPC, mid-answer interruption, negotiation→threat, disappearing threat, contradictory info, repeated question, private whisper near NPCs, ally death, ally surrender, low-HP yield/flee, nothing warrants response, plus 4 ordinary-conversation positive controls.
- **4 targeted multi-round playtest plans (`apps/desktop/scripts/playtest-plans.json`) + 1 scene probe (`scene-probes.json`):** `cargo-coherence-primary`, `cargo-coherence-alt-order`, `cargo-coherence-ai`, `road-coherence-parallel` (run with `--parallel`), and `cargo-dual-stealth-resume`.
- **10-Dimension Sequence Coherence Judge (`apps/desktop/scripts/scene-judge.ts --coherence`):** Evaluates complete multi-round, multi-encounter sequences across all 10 dimensions and explicitly separates `confirmed-failure` from `subjective-preference`.

### Running Targeted Coherence Checks

```bash
# Zero-call validation & deterministic unit tests
pnpm --dir apps/desktop eval:check --suite practice
pnpm --dir packages/gm-core exec tsx --test test/story/npc-coherence.test.ts
pnpm --dir apps/desktop check:probe --match '^coherence-' --dry-run

# Live model checks (always confirm usage-gate projection first; cap with --budget / --max-calls)
pnpm --dir apps/desktop check:probe --match '^coherence-' --runs 3 --session npc-coherence --budget 1m
pnpm --dir apps/desktop playtest cargo-coherence-primary cargo-coherence-alt-order --jobs 2
pnpm --dir apps/desktop playtest road-coherence-parallel --parallel
pnpm --dir apps/desktop scene:judge <save.sqlite> --rounds 1-4 --coherence
```

---

## 4. Assessment of Lightweight Persistent NPC State (Approach C)

Before introducing new database fields for per-NPC situational memory, we tested whether structured `StoryBeat`s + `sceneFacts` + `worldState` (`attitudes`, `npcGoals`, `approval`) + deterministic `npcSituationalAwareness` + `sameSetPredicate` already carry sufficient memory. Across 20/20 micro-probes (3 runs each) and multi-round playtests (`cargo-coherence-ai` 4.90/5, `road-coherence-parallel` 4.90/5, Restraint & Clarity 5/5 in `cargo-coherence-primary`), deterministic derivation from authoritative beats eliminated roll+turn pile-ups, cross-scene amnesia, and redundant chatter with zero schema migration, zero stale-state divergence, and zero risk of leaking global GM notes into per-NPC state. Persistent LLM-written per-NPC state is therefore deferred unless future multi-encounter arcs expose multi-hour memory gaps that `sceneFacts` and `worldState.npcGoals` cannot cover.

**Since January 1, 2027:** earlier scenes did turn out to be a gap. An NPC's prompt held nothing said before the current scene. `packages/gm-core/src/story/replay.ts` now derives it from the saved beats, so there is still no stored per-NPC state. Why, and how it was tested: `plans/character-memory.md`.

---

## 5. Stage Presentation Recommendations (Separate From GM Logic)

The audit identified three presentation issues where coherent transcripts can still read ambiguously on screen. These are documented here for a focused Stage follow-up without expanding this change into a UI redesign:

1. **Active speaker highlight during roll outcomes (`apps/desktop/src/stage-play.tsx:1011`):** `tellerId` reads `paragraphs[paragraph]?.beats[0]?.by.character` instead of the speaking/acting character (`beat.speaker ?? beat.actor`), so `TurnOrder` highlights the rolling hero while an NPC speaks or reacts inside a roll outcome.
2. **Unattributed quotes in 3D Stage mode (`apps/desktop/src/stage-play.tsx:2760-2815`):** In 3D mode (`scene` present), `Plate` is suppressed and floating `Bubbles` hide while the camera moves or a figure projects under 70 px, leaving standalone `line` beats in `<Narration>` as bare quotation marks without speaker or addressee labels. Showing a compact `Speaker → Addressee` cue in the narration bar when bubbles are hidden would eliminate mid-scene speaker confusion.
3. **Recent Story dock context (`apps/desktop/src/stage-play-state.ts:96-110`, `stage-play.tsx:2158`):** `RecentStory` omits the addressee (`to`) on spoken lines and stops pulling prior-round lines when `roundBefore.encounterId !== turn.encounterId` even across same-set transitions. Surfacing addressee tags and bridging same-set rounds would align the log with player expectations.

---

## 6. Remaining Architectural Limitations

1. **Exposed player claiming `"stays hidden"`:** When a player's text asserts staying hidden after a failed Hide roll left them exposed (`cond=[]`), `writeReply` can still emit `private: true`, causing `actingUnseenByNpc` to skip the confronting NPC's follow-up. Guarding `private: true` on non-whisper hero actions when the hero is not mechanically Hidden or out of sight is a targeted follow-up.
2. **Same-set floor re-staging:** Some encounters on the same physical set (such as `the-disturbance`) stage an NPC at a new position on encounter entry before any movement or order beat is narrated (e.g., Elven Fighter starting six feet from the treeline before Aelar orders him off the stern).
3. **Round-timed transitions vs. mid-round `exitMet`:** On 1-round beats (`the-transaction`), `exitMet` firing between human heroes can trigger `advanceTurn` before the last hero takes a turn in that round. Deferring round-timed exit checks until pending human heroes have acted would eliminate premature turn skips.
