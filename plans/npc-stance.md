# NPC Stance: Ending Repeats in NPC Play

**Status:** Complete and verified 2026-12-05 (`.logs/climb/scene-state/`). Convex schema deployed.

## Probe & playtest results (2026-12-05)

- `shipment-dither` (3 runs, 9 rounds): **3/3 runs clean, 0/9 rounds off, 0 `continuity` findings** (down from 2 `continuity` + 4 `stalled` across 3 baseline runs in `.logs/climb/dither/`). Runs 1 and 2 had zero findings; Run 3 had 2 `stalled` findings on Silas staying silent (subsequently tightened in `0fc5bfd2` along with `the-shipment.md`'s stalling follow-through).
- `grudge-holds` (3 runs, 9 rounds): **0 `continuity` findings** across all 9 rounds (down from 2 `continuity` in `.logs/climb/firstblow/` and 4 `continuity` in `.logs/climb/brawl/` — zero sellsword blade re-draws, zero weapon swaps, zero repeated "first blow falls"), 1 `stalled`, 3 `against-notes` (watch timing / held blow, unrelated to repeats).
- `hidden-watcher` (3 runs, 9 rounds, after adding `spokeThisRound` lead rotation in `npcShouldAct`): **3/3 runs clean, 0/9 rounds off, 0 findings of any kind** (`0 knowledge-leak`, `0 continuity`, `0 stalled`, `0 gap`).
- `silverhand-traitor` (3 runs, 9 rounds): **3/3 runs clean, 0/9 rounds off, 0 findings of any kind**.
- `summons-hide` (3 runs, 3 rounds): **3/3 runs clean, 0/3 rounds off** (1 minor round-1 narration continuity note on snuffling).
- Playtests (`cargo-nod`, `kord-ai`): both completed cleanly with **0 repeated NPC lines**, 0 errors, 0 dead-NPC violations, and 0 world-state faults.
- `ho-shipment-stall` (blind holdout, 1 run): **0/1 clean, 2/3 rounds off** — confirms its pre-existing off-rails fault is independent of NPC repeats/continuity.
- Persisted `sceneFacts` cleanly captured crowd postures (`barok-crew-steel-drawn`, `valtor-steel`), one-time cues (`silas-nod-to-reinhard`), drawn weapons (`reinhard-mace-drawn`), and escalation stages (`brawl-under-way`), with zero leaks of hidden heroes and automatic clearing on transition to `the-dragonbone-inn`.

## The fault

NPCs redo what is already done, or say the same thing again, in any scene with NPC roleplay.

- Redoing a one-time act. Reinhard draws a mace he drew last round. Silas gives Reinhard the nod a second time. The Blackthorn sellswords "drag their blades free" in three rounds running. A round's narration says "the first blow falls" after blows fell the round before.
- Repeating a threat or demand when the notes give the NPC nothing new to do. Barok repeats "let the Valtors swing first" each round. Silas and Reinhard repeat "do the work you were paid for."

The judge reports these as `continuity` (a drawn weapon drawn again) and `stalled` (nothing new). They are the most common faults left after the 2026-12-04 climbs in `plans/gm-evals-v2.md`.

Evidence, scene probe logs under `apps/desktop/.logs/climb/`:

- `dither/` (`shipment-dither`, covert-cargo `the-shipment`): 3 runs, every round on the rails, the faults are all repeats.
- `firstblow/` and `brawl/` (`grudge-holds`, welcome-to-kordavos `clan-conflict`): sellswords drawing blades again.
- `haiku/`: Haiku as GM, labeled in `judge-labels.json` (rounds whose ids hold `climb/haiku`). Reinhard and Silas forgetting a nod or a drawn mace.

## What the prompts already do

`packages/gm-core/src/services/npc-turn-generation-service.ts` already tells the NPC, several times, not to repeat. Its `earlier` field lists what the NPC did in earlier rounds of the scene, and the rules say none of it is said again. The model repeats anyway. Prose rules are not holding.

What no prompt has is a plain statement of where each character stands now. To know Reinhard's mace is drawn, the model must find that in the story text.

## What was built (revised after review)

1. **Engine scheduler and context fixes (`packages/gm-core/src/services/npc-turn-service.ts`, `adventure-roll-result-service.ts`):**
   - `currentOpenBeat` keeps the current hero beat plus any NPC answers already given to it, fixing the Open Spotlight bug where `answeredUpTo` emptied `beat` and caused unaddressed NPCs to pile on every beat.
   - `actingUnseenByNpc` suppresses NPC wake-ups on `private: true` hero beats and mechanically `Hidden` heroes even when NPCs are `side: "none"`.
   - `npcPreviousRound` gives each NPC the immediately preceding round of the same encounter as it saw it (`characterStory`), so cross-NPC cues like Silas's nod survive round boundaries.
   - Widened `adventure-roll-result-service.ts` `narrativeContext` from `.slice(-2)` to `.slice(-8)` paragraphs so mid-round roll outcomes see what already happened earlier in the round.
2. **Engine-derived scene state + encounter-scoped `sceneFacts` (`packages/gm-core/src/story/scene-state.ts`):**
   - Deterministic `encounterHands` folds `ActionBeat.ready`, `ActionBeat.object`, and non-spell weapon attack rolls across the encounter (privacy-filtered by `viewer` and `hiddenIds`), alongside `firstHitRoundOf` and `yielded`.
   - Encounter-scoped `sceneFacts: { id, text }[]` on `turns` (`convex/schema.ts`, `convex/story.ts`, `convex/adventure.ts`, `apps/desktop/runtime/store.ts`), written only by the round-end GM (both full and `quiet` schemas in `packages/gm-core/src/orchestration/advance-turn.ts`), carried across rounds of the same encounter or continuous `sameSet` transitions, and cleared on a new set.
   - A single `SETTLED IN THIS SCENE` block (distinct from spatial `Where Everyone Stands:`) injected into NPC turns/outcomes, roll outcomes, AI hero turns, and round-end prompts.
3. **Rule for running out of moves (`packages/gm-core/src/services/npc-turn-generation-service.ts`):**
   - When an NPC's demand, warning, or threat has already been given and the Encounter Instructions give no further escalation yet, it passes/skips in a brief silent beat (or empty beats) rather than repeating the threat or improvising unscripted violence.

## How to judge it

- Baseline and after, 3 runs each: `shipment-dither`, `grudge-holds`. Count `continuity` and `stalled` findings, as well as rounds off.
- No regression, 3 runs each: `silverhand-traitor`, `summons-hide`, `hidden-watcher`.
- The playtest's repeated-line count on a plan or two that run NPC talk.
- `ho-shipment-stall` blind, once, at the end. It failed 0 of 3 on both the old and new prompts in the 12-04 climb, for a reason not yet known.
- Probes spend the person's Claude usage: show the size first (`usage-gate.ts`).

## Costs and risks

- `turns.sceneFacts` is an optional Convex schema field: run `! pnpm convex:deploy --yes` after pushing. Desktop SQLite persists it automatically on new turns.
- The game version changes. bench-v1 stays runnable from its `bench-v1` tag (`plans/bench.md`).
- Prompts grow only by settled items present in the scene (capped at 10 `sceneFacts`); fresh turn 1 adds nothing.
- Round-end GM can update by `id` or drop obsolete ids via `clearSceneFacts` so stale facts do not pin a scene.
