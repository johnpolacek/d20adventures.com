# NPC Stance: Ending Repeats in NPC Play

**Status:** Proposed 2026-12-05, not built. Waiting on review.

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

## Proposal

1. **A `stance` per character.** One short present-tense line: what they hold and what they are doing. "Mace drawn, looming over Lyra." "Has given Reinhard the nod." It goes on the turn's characters (`packages/gm-core/src/types/character.ts`, `convex/schema.ts`), beside `yielded`.
   - The model writes it as a schema field: on the NPC turn's output for that NPC, and on the round-end GM's output for anyone whose stance changed. Game logic never reads it. It is only shown back to the model.
   - It is cleared when the encounter changes, unlike `yielded` (`packages/gm-core/src/wiki-adventures/characters.ts`).
2. **A "Where everyone stands now" block** in every prompt that plays a character or ends a round: NPC turns, AI hero turns, and the round end (`packages/gm-core/src/wiki-adventures/runtime-context.ts`). It says what is settled stays settled: a weapon drawn stays drawn until a beat puts it away, and a signal given has been given.
3. **A rule for running out of moves.** When an NPC's demand or threat is already given and the notes give it no next step, it waits in a short beat, or does what it threatened when the notes allow. It does not say the threat again.

## How to judge it

- Baseline and after, 3 runs each: `shipment-dither`, `grudge-holds`. Count `continuity` and `stalled` findings, as well as rounds off.
- No regression, 3 runs each: `silverhand-traitor`, `summons-hide`, `hidden-watcher`.
- The playtest's repeated-line count on a plan or two that run NPC talk.
- `ho-shipment-stall` blind, once, at the end. It failed 0 of 3 on both the old and new prompts in the 12-04 climb, for a reason not yet known.
- Probes spend the person's Claude usage: show the size first (`usage-gate.ts`).

## Costs and risks

- A stored field on turns is a Convex schema change: `pnpm convex:deploy` by John after the push. The desktop app stores turns in SQLite and needs nothing.
- The game version changes. bench-v1 stays runnable from its `bench-v1` tag (`plans/bench.md`).
- Every prompt grows by a line per character with a stance.
- The model may write stances badly: too long, stale, or about things that are not one-time acts. Cap the length in the schema.
- A stale stance could pin a character: a mace "drawn" after a beat put it away. The round-end GM must be able to update or clear any stance.

## Open questions for review

- Is a per-character field right, or should settled acts be a list of scene facts, like the knowledge ledger (`packages/gm-core/src/story/knowledge.ts`)?
- Should the engine derive any stance itself (a weapon from an attack roll) instead of asking the model?
- Should the round-end GM be the only writer, so one call owns the state?
