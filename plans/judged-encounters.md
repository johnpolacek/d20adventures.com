# Judged Encounters

Goal: write an encounter as prose, as now. A drafting step reads it and adds the structure beside it: what to keep track of, what a judge model decides, and what each answer causes. In play the judge answers, the game applies the outcome, and the game master only tells it. Opened 2026-12-31.

**Status:** the format, the game's side and the compiler checks are built. Drafting Covert Cargo next. Covert Cargo first, as a trial. `bench-v2` is paused before its freeze until the trial is decided (`plans/bench-v2.md`, Phase 5).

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

Checked against the code on December 31, before building. Six things changed from the first draft, each marked **Changed**.

### 1. Format

In encounter frontmatter. An encounter without `judge` plays exactly as today, so the trial can be dropped by removing the blocks.

```yaml
judge:
  questions:
    - id: "lyraVerdict"
      ask: "What has Lyra told Silas or Reinhard about the crate?"
      from: "when Lyra says the shipment is fake or has no magical properties"
      choices:
        magic: "She confirmed its magic, in words or with a nod to Silas."
        fake: "She said it is fake or has no magic, true or not."
    - id: "lyraClear"
      ask: "Has Lyra got away from Silas and Reinhard?"
      from: "If Lyra gets off the boat by her own doing and loses them, she has escaped."
  sets:
    - when: { inWater: "1749159962941" }
      setFlags: { cargo.lyraWet: true }
transitionRules:
  - to: "the-crate"
    takenWhen: { all: [{ out: "npcs-1749163978757" }, { out: "npcs-1749181492795" }] }
  - to: "the-escape"
    takenWhen: { all: [{ not: { aboard: "heroes" } }, { judged: "lyraClear" }] }
```

- A question with no `choices` is yes or no. Every question can also be answered “not yet”, and that is the answer when unsure.
- `requires` still says whether a way out may be taken. `takenWhen` says it is taken.
- **Changed: a way out can test what the game records about people, not only flags.** `out` (dead, down, fled or yielded), `attacked`, `aboard`, `inWater`, `has` (a condition such as Charmed), `roundAtLeast`, and `judged`. In Battle on the Boat, both men beaten and Lyra in the river with no one aboard are on record, so neither needs a judge. Only “has she lost them?” does.
- **Changed: these kinds work only in `takenWhen` and the judge's own `sets`.** Loot, variants and hotspots are read where there is no round to look at, so they keep `WorldCondition`.
- An outcome is more than an exit. `sets` sets a flag when its condition holds, whether or not the scene ends. The game master can no longer set that flag in the scene.
- **Exits use conditions, never a total score.** With a score, four of five could open the gate with no one in the book.
- Two ways out true at once: the first in `transitionRules` wins, so order them.
- A question marked `canChange` is asked again after it is answered, since Silas can agree to pay and then refuse.

### 2. Who Decides

- In a judged encounter the judge answers and the game picks the way out. The round-end GM is told which it is and only tells it, as the ferry crossing does now. `nextEncounterId` from the GM is then ignored.
- The judge gives the number of the story beat that shows each answer. The game drops an answer whose beat is not in this scene.
- **Changed: the judge reads the questions and the story, not the scene's long GM notes.** So each question must stand alone, and the call should cost less than today's 6,000 tokens.
- Today's rule for a clever way nobody wrote (`improvised`, backed by a settled roll, fact or flag) goes in the same call. With no question open it is asked once, at the round's end.
- Rescues, ways out that wait for the whole party, and `playersNote` keep working as they do now.
- **Changed: where a host cannot say who is aboard, a scene that asks that plays the old way.**
- If the judge cannot be reached in the middle of a round, the round plays on. At the round's end it fails as a round end does now, and can be tried again.

### 3. When It Is Asked

- In place of the exit check, at the same moments: `npc-turn-service.ts`, and `checkExit` in `apps/desktop/runtime/host.ts` for parallel exploration.
- Also at the round's end when the story has grown since it was last asked. That is a new call in a round nobody follows. Measure the wait. The app already writes ahead while the last beat is being read.
- **Changed: a condition is true, false or not known yet.** Only a question that could still change which way is taken is asked. When the record settles it, there is no call.

### 4. What It Remembers

- Answers stay on the turn as `judged`, a plain list of question and answer, and carry to the next round of the same scene. They are cleared on leaving it.
- Within a round they are kept in memory. If the app closes, the round's end asks again.
- When a player takes back an action, the answers it gave go with it.
- Other players' screens are never sent them.
- Desktop saves keep `Save.version` at 1, so the field is optional. Hosted games write to Convex, so its validators need it too, and `convex:deploy` must go out before the desktop release that sends it. Both are John's to run.

### 5. The Drafting Step

- A repo skill, `.agents/skills/structure-encounter/SKILL.md`, since adventures are made by an agent editing files on disk with the Studio to inspect them (`plans/adventure-plans-v2.md`, Owner Decisions).
- It reads one encounter with its neighbours and the adventure's flags, writes the frontmatter, and leaves the prose alone. It reports anything the prose leaves open instead of inventing an answer.
- `from` quotes the sentence a question came from. The compiler warns when that sentence is gone, so an edit to the prose shows which question to look at again.
- Check with `d20_file_validate` and save with `d20_file_save`, which can be rolled back. Show the questions in the Studio's Scene Inspector once the trial passes, not before.
- Test the skill on a scene it was not written against.

### 6. Compiler Checks

In `lib/wiki-adventures/judge-check.ts`, called by the compiler: an unknown question or choice, a choice nothing reads, a way out with no `takenWhen` in a judged scene, a scene with questions and no way out left, a `from` that is not in the file, a person or condition nobody has, a watchhouse or a way left to the GM in a judged scene, and more than six questions in a scene.

## Authoring Rules That Still Hold

- A round limit is only for an outside event, such as a fuse or a line moving up. Never put one on a way out that chooses for the players (`plans/adventure-plans-v2.md`, Guided Authoring Rules, 3).
- No pattern matching on what a player or model wrote (`scripts/regex-check.ts`).
- Flags come from the declared list. A model never makes one up.

## The Trial: Covert Cargo

Eleven scenes, 24 ways out, eight scenes with a choice to judge. Most turn on what someone said or decided, so it tests the judge well. It has almost no round limits. Test `roundAtLeast` with unit tests, and with the gate scene later.

1. **Baseline, free.** Note the commit. Collect the test rounds: `scripts/judge-labels.json` holds 109 Covert Cargo rounds with their stories, and `.logs/sweeps/*/run1/cargo-disturb/adventure.sqlite` holds whole games on three models. Those labels are for the scene judge and say nothing about exits.
2. **Label, free. Done December 31.** `apps/desktop/scripts/exit-labels.json` holds 152 rounds: every distinct real round from seven scenes, and 53 of the 76 from The Shipment, whose rounds are close copies of each other. An agent labeled them against the written rules at the top of that file, before any model answered. Labels are the way out met, the beat that met it, and the answer to each question. 25 rounds turn on where someone stands and not on the words, so they test the game's side and stay out of the judge's score.
   - Split in half within each scene and outcome. The held-out half has 25 rounds with a way out met and 36 with none.
   - **The limit:** The Fake, The Crate and The Escape have six real rounds between them. Many rounds come from the same scripts, so the halves are not strangers. Extra rounds written by hand may tune the questions and are never scored.
   - **The prose left two things open.** Going to Kordavos with no road named: labeled as the Marquis Road, which every scripted game takes. Lyra herself spotting a watcher, when “anyone aboard” makes a disturbance: left out of the score.
3. **Build the format, the game's side and the checks, free. Done December 31.** Unit tests first: conditions, order, unsure, a beat that is not there, answers kept across rounds, an encounter with no `judge` unchanged.
   - All 420 round-end and exit-check prompts the playtest plans and probes can build came out the same, letter for letter, before and after.
   - The code: `story/judged.ts` (conditions), `services/scene-judge-service.ts` (the judge), `exit-check-service.ts` and `orchestration/advance-turn.ts` (where it is asked), all in `packages/gm-core/src`.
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
