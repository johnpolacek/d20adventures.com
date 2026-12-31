# Judged Encounters

Goal: write an encounter as prose, as now. A drafting step reads it and adds the structure beside it: what to keep track of, what a judge model decides, and what each answer causes. In play the judge answers, the game applies the outcome, and the game master only tells it. Opened 2026-12-31.

**Status:** planned, nothing built. Covert Cargo first, as a trial. `bench-v2` is paused before its freeze until the trial is decided (`plans/bench-v2.md`, Phase 5).

## John's Decisions, December 31

- A judge model decides whether a condition was met. A condition is yes or no, or multiple choice. The game does the outcome.
- The structure is drafted once, when the adventure is written, and saved with it. It is not worked out during play, so every table gets the same rules and they can be tested first.
- Pause the bench, write this plan, and build the trial on Covert Cargo only.
- Roll out to Welcome to Kordavos only if the trial is clearly better. If not, drop it and resume the bench where it stopped.
- No probe, playtest, judge or bench run without John's OK on a shown cost.

## How It Works Today

- The three adventures have 123 ways out: 13 in The Midnight Summons, 24 in Covert Cargo, 86 in Welcome to Kordavos. Each is a sentence under `## Transitions`. Six have a `requires` the game checks, three in Covert Cargo and three in Kordavos. A model judges the rest.
- **It is decided twice.** First a small question, the exit check (`packages/gm-core/src/services/exit-check-service.ts`), asked after someone acts. It can only end the round. Then the round-end game master picks the next scene again, in one long prompt that also asks for the telling, the summary, knowledge, payments and more (`buildWikiEncounterProgressionPrompt` in `wiki-adventures/runtime-context.ts`, used by `orchestration/advance-turn.ts`).
- The exit check is not asked when nobody is left to act after the last hero. Then only the round end decides.
- **The question types exist.** `Decider` in `packages/gm-core/src/ports.ts` takes yes or no, choice and score questions and answers with probabilities. Only the website supplies one (`lib/gm-server/decider.ts`). The desktop asks the player's own model with `exitSchema`.
- **The game already records** the round, deaths, declared world flags, faction standing, NPC attitudes, coins paid, locks, traps, puzzles, props and pockets. `WorldCondition` in `story/world-state.ts` reads flags, deaths, standing and attitudes, with `all`, `any` and `not`.
- **The game already overrules the round end once.** At the Road's ferry crossing, `roadDeparture` picks the destination and drops the GM's beats when they disagree (`fork` in `advance-turn.ts`).

## Evidence

- In the December 29 calibration the small question did better than the long prompt. The five fairly graded exit-check probes were right in 44 of 45 runs on three models. The six round-end `festival-*` rulings were right in 18 of 18 on Sonnet and Luna and 10 of 18 on Haiku. They are different questions, so this is a hint and not proof.
- On December 31 Luna kept the heroes in the gate scene in 3 of 6 runs, though its notes say it lasts one round. That was the round end's choice.
- An exit check took about 2 seconds and 6,000 fresh tokens. A round end takes about 20,000.
- Not known: whether a judge with several questions is as good as one with a single question. The trial has to show it.

## Design

A starting point, not a contract. Change it where the code shows a better way, and say so here.

### 1. Format

In encounter frontmatter. An encounter without `judge` plays exactly as today, so the trial can be dropped by removing the blocks.

```yaml
judge:
  - id: "lyraVerdict"
    ask: "What has Lyra told Silas about the shipment?"
    from: "when Lyra says the shipment is fake or has no magical properties"
    choices:
      magic: "She confirmed its magic, in words or with a nod to him."
      fake: "She said it is fake or has no magic, true or not."
  - id: "stirAboard"
    ask: "Has anyone aboard noticed Poppen or Thalbern, or turned toward a noise from the bank?"
    from: "anyone aboard notices either of them, or a sentry hears a noise from the bank"
transitionRules:
  - to: "the-transaction"
    requires: { notFlag: "cargo.caseStolen" }
    takenWhen: { judged: { id: "lyraVerdict", equals: "magic" } }
  - to: "the-fake"
    takenWhen: { judged: { id: "lyraVerdict", equals: "fake" } }
```

- A question with no `choices` is yes or no. Every question can also be answered “not yet”, and that is the answer when unsure.
- `requires` still says whether a way out may be taken. `takenWhen` says it is taken. Both are a `WorldCondition`, with two new kinds: `judged`, and `roundAtLeast` for a limit the game counts.
- An outcome is more than an exit. `sets` can set a flag, standing or attitude when its condition holds, whether or not the scene ends.
- **Exits use conditions, never a total score.** With a score, four of five could open the gate with no one in the book. A score question is for something soft, such as how impressed Lady Astrid is, and reads against a written line per step.
- Ask the judge nothing the game records. If a flag, a lock or a payment settles it, test that.
- Two ways out true at once: the first listed wins, so order them.

### 2. Who Decides

- In a judged encounter the judge answers and the game picks the way out. The round-end GM is told which it is and only tells it, as the ferry crossing does now. `nextEncounterId` from the GM is then ignored.
- The judge gives the number of the story beat that shows each answer. The game drops an answer whose beat is not in this scene.
- Keep today's rule for a clever way nobody wrote (`improvised`, backed by a settled roll, fact or flag). A structured scene must not block a good idea.
- Rescues, ways out that wait for the whole party, and `playersNote` keep working as they do now.

### 3. When It Is Asked

- In place of the exit check, at the same moments: `npc-turn-service.ts`, and `checkExit` in `apps/desktop/runtime/host.ts` for parallel exploration.
- Also at the round's end when the story has grown since it was last asked. That is a new call in a round nobody follows. Measure the wait, and try asking it while the last beat is being read.
- One call for all of a scene's open questions. Skip those the game can already rule out.

### 4. What It Remembers

- A condition can be met over several rounds, such as each traveller giving a name. Keep settled answers on the turn beside `sceneFacts`, carried to the next round of the same scene, and send only the open questions.
- Desktop saves keep `Save.version` at 1, so the field is optional. Hosted games write to Convex, so its validators need it too, and `convex:deploy` must go out before the desktop release that sends it. Both are John's to run.

### 5. The Drafting Step

- A repo skill, such as `.agents/skills/structure-encounter/SKILL.md`, since adventures are made by an agent editing files on disk with the Studio to inspect them (`plans/adventure-plans-v2.md`, Owner Decisions).
- It reads one encounter with its neighbours and the adventure's flags, writes the frontmatter, and leaves the prose alone. It reports anything the prose leaves open instead of inventing an answer.
- `from` quotes the sentence a question came from. The compiler warns when that sentence is gone, so an edit to the prose shows which question to look at again.
- Check with `d20_file_validate` and save with `d20_file_save`, which can be rolled back. Show the questions in the Studio's Scene Inspector once the trial passes, not before.
- Test the skill on a scene it was not written against.

### 6. Compiler Checks

In `lib/wiki-adventures/compiler.ts`: an unknown question or choice, a choice nothing reads, a way out that can never be taken, a scene with questions and no way out left, a `from` that is not in the file, and more than about six questions in a scene.

## Authoring Rules That Still Hold

- A round limit is only for an outside event, such as a fuse or a line moving up. Never put one on a way out that chooses for the players (`plans/adventure-plans-v2.md`, Guided Authoring Rules, 3).
- No pattern matching on what a player or model wrote (`scripts/regex-check.ts`).
- Flags come from the declared list. A model never makes one up.

## The Trial: Covert Cargo

Eleven scenes, 24 ways out, eight scenes with a choice to judge. Most turn on what someone said or decided, so it tests the judge well. It has almost no round limits. Test `roundAtLeast` with unit tests, and with the gate scene later.

1. **Baseline, free.** Note the commit. Collect the test rounds: `scripts/judge-labels.json` holds 109 Covert Cargo rounds with their stories, and `.logs/sweeps/*/run1/cargo-disturb/adventure.sqlite` holds whole games on three models. Those labels are for the scene judge and say nothing about exits.
2. **Label, free.** Write the right answer for each question on each round, blind, before any model answers. An agent does this against the written rules. John is not asked to label. Split into a tuning half and a held-out half.
3. **Build the format, the game's side and the checks, free.** Unit tests first: conditions, order, unsure, a beat that is not there, answers kept across rounds, an encounter with no `judge` unchanged.
4. **Draft Covert Cargo with the skill, free.** Read the result against the prose.
5. **Judge test, paid.** The old exit check and the new judge on the same held-out rounds, on Sonnet 5.6, Haiku 5.5 and GPT-6 Luna at medium effort. Allow 6,000 to 8,000 fresh tokens a call.
6. **Play it, paid.** `cargo-nod`, `cargo-fake` and `cargo-disturb`, old and new, on the same three models. Take the cost from real spend, since projections run low: a round-end call was projected at 11,000 tokens and took 22,000.

Set the bar before step 5 and do not move it. A starting proposal:

- On held-out rounds, the judge catches at least 90% of met conditions and passes at least 90% of unmet ones, on each model.
- It beats the old check on the same rounds, and is worse on no model.
- No wrong scene in any playthrough, and no more stalled rounds than before.
- The wait at a round's end does not grow by more than a second.

## If It Passes

- Structure Welcome to Kordavos an act at a time, then The Midnight Summons.
- Rework the bench: 14 of the 64 `bench-v2` rulings are exits, `cargo-disturb` is one of its six playthroughs, and the others all pass through scene changes. The judge becomes what those probes test. Then freeze.

## If It Does Not

Remove the `judge` blocks and `takenWhen`, keep whatever was useful in the compiler, write what was learned here, and resume `bench-v2` at Phase 5.
