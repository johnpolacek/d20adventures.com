# Judged Encounters

Goal: write an encounter as prose, as now. A drafting step reads it and adds the structure beside it: what to keep track of, what a judge model decides, and what each answer causes. In play the judge answers, the game applies the outcome, and the game master only tells it. Opened 2026-12-31.

**Status:** the format, the game's side, the compiler checks and Covert Cargo's blocks are built. John approved the paid judge test on December 31, capped at 3 million tokens. The judge passed it: every held-out round right on all three models. Thirteen games are played the new way (step 6). Haiku's last three meet the bar. GPT-6 Luna needed three changes and then two small fixes. Each of its three scripts, as last played, has no wrong scene and no stalled round. **One line of the bar is still not met:** on Luna a round's end takes about a second longer, 1.3 seconds in the middle (“The Verdict”). **John chose on December 31 to keep it, take the extra second, and go on to the new outcomes for Covert Cargo.** Covert Cargo first, as a trial. `bench-v2` is paused before its freeze until the trial is decided (`plans/bench-v2.md`, Phase 5).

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

Checked against the code on December 31, before building. Six things changed from the first draft, and two more in tuning, each marked **Changed**.

### 1. Format

In encounter frontmatter. An encounter without `judge` plays exactly as today, so the trial can be dropped by removing the blocks.

```yaml
judge:
  questions:
    - id: "lyraClear"
      ask: "Has Lyra got off the boat by her own doing and lost both Silas and Reinhard?"
      from: "If Lyra gets off the boat by her own doing and loses them, she has escaped."
    - id: "silasDecides"
      ask: "What has Silas settled on about paying Aelar with the scrollcase?"
      from: "Once Silas says he will pay, end the scene on his word"
      canChange: true
      choices:
        pay: "He said he will hand over the scrollcase."
        refuse: "He said he will not pay."
  sets:
    - when: { inWater: "1749159962941" }
      setFlags: { cargo.lyraWet: true }
transitionRules:
  - to: "the-crate"
    takenWhen: { all: [{ out: "npcs-1749163978757" }, { out: "npcs-1749181492795" }] }
  - to: "the-escape"
    takenWhen: { all: [{ not: { aboard: "heroes" } }, { judged: "lyraClear" }] }
```

The kinds, shortened from two scenes. The real blocks are in Covert Cargo's encounter files.

- A question with no `choices` is yes or no. Every question can also be answered “not yet”, and that is the answer when unsure.
- `requires` still says whether a way out may be taken. `takenWhen` says it is taken.
- **Changed: a way out can test what the game records about people, not only flags.** `out` (dead, down, fled or yielded), `attacked`, `aboard`, `inWater`, `has` (a condition such as Charmed), `roundAtLeast`, and `judged`. In Battle on the Boat, both men beaten and Lyra in the river with no one aboard are on record, so neither needs a judge. Only “has she lost them?” does.
- `roundAtLeast: 3` means three rounds of the scene have been played out, so it comes true as the third ends. Counted from the start of a round, it would end the third after its first actor.
- **Changed: these kinds work only in `takenWhen` and the judge's own `sets`.** Loot, variants and hotspots are read where there is no round to look at, so they keep `WorldCondition`.
- An outcome is more than an exit. `sets` sets a flag when its condition holds, whether or not the scene ends. The game master can no longer set that flag in the scene.
  - **Added for the captured tug:** `reopens: { id, equals }` beside `setFlags` takes back that answer, from whoever gave it, as the flag is first set. An answer stands until another is given, so without it a hero who hears a warning and hesitates would be held to what they said before.
- **Exits use conditions, never a total score.** With a score, four of five could open the gate with no one in the book.
- Two ways out true at once: the first in `transitionRules` wins, so order them.
- A question marked `canChange` is asked again after it is answered, since Silas can agree to pay and then refuse.
- **Changed in tuning: a question marked `eachHero` is asked of each hero apart,** whom it names as `{hero}`. The judge says where Lyra is going, where Poppen is, where Thalbern is. The game knows who can answer and counts whether they agree. What each has said is kept for the next round.
- **Changed in tuning: a question marked `byWord` is settled by what someone says.** Elsewhere the judge is told that a promise is not the deed.
- **Added after Haiku's games: a player can click the way the others chose.** John's idea and his shape for it. Once another hero has said where they are going, a hero who has not is shown “Go With Lyra and Thalbern” and “Something Else…”, which brings back the reply box.
  - `offer` on the question gives the words for each answer. The click is a reply like any other, with its answer beside it, so the judge is not asked about that hero.
  - Only ways a hero in the scene has chosen are shown, so it gives nothing away. Nothing is shown in a fight. `services/way-offer.ts` finds them.
  - It is in games on one computer. Guests of a hosted game type for now, and need the new saved `pick` in Convex first.
- **Added for a party that cannot agree: `mostDecide`,** beside `eachHero` and `offer`. John’s call. Without it every hero must give one answer.
  - Heads are counted only as a round ends. An answer leads once half the heroes or more give it, and more than give any other. Two of three lead, and so does one of two while the other says nothing.
  - The first round it leads, the game says so and the others have a round to come along or choose. If it still leads a round later, the party goes. A hero who never said goes with them.
  - A hero who chose otherwise parts from them. The flag `parted.<hero>` keeps the ending their own choice leads to, and their closing line is read from it (`story/epilogue.ts`).
  - With everyone’s choice in and none leading, the game says once that the party is split, and waits.
  - Every way such a question takes must end the story, since one who parts has no scenes of their own. The compiler checks it.
  - **Added for Nightfall at the Pier: `stays`** names an answer that leads to another scene, such as waiting, with an ending beside it. Nobody parts over that answer. One who gives it while most set out gets the ending.
  - What the game tells of the count is left out of what the judge reads, or it would take it for a hero’s word.
- **Added for the stowaway: a hero can ride apart from the others.** An encounter with a `stowaways` block opens as a boat leaves, and a hero hidden aboard goes with it. They have no place on the floor, which is how the game knows (`isApart` in `utils/turn-actors.ts`), so no saved field is new. `sheet/stowaways.ts` has who rides, who comes back and what they read.
  - A question marked `eachRider` asks of each, as the round ends, whether they have left the boat. A yes puts them back with the others.
  - An NPC's `searches` gives its turn to the Search action on a condition, so no model chooses when a boat is searched, or searches it twice.
- **Added for Reinhard: an NPC's `throwsOverboard` names whom they mean to put over the side, and while what holds.** The game then plans each turn (`sheet/throw-overboard.ts`): a shove from the right side of them, or whichever is quicker of a grab and a strike. The model only tells it. `shoveOver` on the encounter gives the words for a shove over the boat's rail, and with none the rail holds. No saved field is new.
- **Added for Silas: an NPC's `castsOff` names where the boat's line is tied, and when they make for it.** The game walks them there with the Dodge action, and has them cut it on their next turn (`sheet/cast-off.ts`). It tells both turns in the encounter's own words, with no model call. The round that ends sets the flag the boat's `drift` waits on. No saved field is new: the Dodge at the line is what the next turn reads.
- **Added for Nightfall at the Pier: an entry in `sets` may have `moves`,** who walks where as its flags are set. The game walks them, out of a fight and up to 60 feet, whatever the round's telling says of them. No saved field is new.
- **Added after Nightfall's first playtest: a question may have `byGame`,** a condition on which the game answers yes itself as a round ends. Haiku kept the haulers at their ropes for six rounds and the tug never left. Now it goes after two quiet rounds at the pier. It may wait on another question, such as whether the heroes are holding the boat.
  - The round-end prompt quotes what an entry's `tells` is about to say, so the game master does not tell it first.
  - While every hero is hidden and no blow has landed, a scene that opened in exploration stays there, though foes are present (`nextModeContinuing`).
  - `heroesStay: true` on an encounter opens the heroes where they stood, if it is on the same set. One standing where a foe comes in takes their staged spot.
- **Added for Silas and Reinhard: an NPC marked `neverYields` is never marked yielded,** whoever tells it. It is saved on the NPC, so hosted games need it in Convex first, with `judged` and `pick`.
- **Added for the elves' bowmen: a death a hero is warned of.** `deaths` in a judge block names two questions asked of each hero as a round ends: whether they have been warned, and whether they went on. Going on counts only from the round after the warning. The game then kills that hero with no roll, even in an adventure with `playerDeath: false`, and tells it: `told` to that hero, `heard` to the rest. No way out is taken that round, so the others can act on it. No saved field is new.
- **Added after Haiku's games: AI companions go where the players go.** They are not asked while a player's hero can answer, so a quiet companion holds nobody.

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
- Also at the round's end when the story has grown since it was last asked. That is a new call in a round nobody follows. The app already writes ahead while the last beat is being read.
- **Added after the games: the round-end game master is asked beside that call,** on the guess that the scene goes on (`ahead` in `roundEndAsk`). What it wrote is used when the judge takes no way out, and thrown away when it does. Where the record settles the scene there is no judge to wait for, and no guess.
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

Thirteen scenes, ten with a choice to judge. Most turn on what someone said or decided, so it tests the judge well. It has almost no round limits. Test `roundAtLeast` with unit tests, and with the gate scene later.

1. **Baseline, free.** Note the commit. Collect the test rounds: `scripts/judge-labels.json` holds 109 Covert Cargo rounds with their stories, and `.logs/sweeps/*/run1/cargo-disturb/adventure.sqlite` holds whole games on three models. Those labels are for the scene judge and say nothing about exits.
2. **Label, free. Done December 31.** `apps/desktop/scripts/exit-labels.json` holds 152 rounds: every distinct real round from seven scenes, and 53 of the 76 from The Shipment, whose rounds are close copies of each other. An agent labeled them against the written rules at the top of that file, before any model answered. Labels are the way out met, the beat that met it, and the answer to each question. 25 rounds turn on where someone stands and not on the words, so they test the game's side and stay out of the judge's score.
   - Split in half within each scene and outcome. The held-out half has 25 rounds with a way out met and 36 with none. The tuning half has 26 and 39. In the rest the way out is left open.
   - **The limit:** The Fake, The Crate and The Escape have six real rounds between them. Many rounds come from the same scripts, so the halves are not strangers. Extra rounds written by hand may tune the questions and are never scored.
   - **The prose left two things open.** Going to Kordavos with no road named: labeled as the Marquis Road, which every scripted game takes. Lyra herself spotting a watcher, when “anyone aboard” makes a disturbance: left out of the score.
3. **Build the format, the game's side and the checks, free. Done December 31.** Unit tests first: conditions, order, unsure, a beat that is not there, answers kept across rounds, an encounter with no `judge` unchanged.
   - All 420 round-end and exit-check prompts the playtest plans and probes can build came out the same, letter for letter, before and after.
   - The code: `story/judged.ts` (conditions), `services/scene-judge-service.ts` (the judge), `exit-check-service.ts` and `orchestration/advance-turn.ts` (where it is asked), all in `packages/gm-core/src`.
4. **Draft Covert Cargo with the skill, free. Done December 31.** Eight scenes have a block, with 17 questions between them, ten of them different. The other three have one way on or none.
   - Each question was read against the sentence it came from. A free replay of the 38 tuning rounds whose saves are kept, with the labels as the judge's answers, sends all 26 settled ones where the label says. The label leaves the way out open in the other 12.
   - With the blocks taken off, all 420 prompts are the old ones letter for letter. So the trial can be dropped by removing them.
   - Tried on a scene it was not written against, Kordavos's gate (`the-front-of-the-line`), in memory only. It compiled clean, and showed the round count above and the next rule.
   - **New rule: what a question asks must show before the round ends.** An answer the game master would only tell at the round's end comes a round late.
   - The replay found two faults in the game's side, both fixed. Someone shoved into the water beside the hull still counted as aboard. Someone who is down and heaved over is only told, never moved, so `lyraHeaved` asks.
   - Exit probes in `check-probe.ts` play with the judge taken off, so the questions `bench-v2` was built on have not changed.
   - **The prose leaves four things open, for John:** Lyra herself spotting a watcher. Lyra bolting in The Shipment, which has no way out for it. Lyra gone from The Transaction while another hero hides aboard. A hero the telling puts on deck while the record leaves them on the gangway, who does not count as aboard: in two old rounds the game would have gone to Overboard while the old game master fought on.
5. **Judge test, paid. Done December 31, and passed.** `pnpm --dir apps/desktop exit:test` asks the old exit check and the new judge about the same held-out rounds, on Sonnet 5.6, Haiku 5.5 and GPT-6 Luna at medium effort.
   - Each round that met a way out is asked about whole, and again stopped just before the one who met it began to act, where anyone had acted by then. The second is the hardest “not yet” there is, and the check is asked at that moment in play.
   - Held out: 20 rounds with a way out met for the judge to say, 36 with none, 16 stopped just short. Five more turn on the game's record. The old check is asked about them and the judge is not. The game's side of those five is replayed free where the save is kept.
   - The old check is right for ending a met round, unless it names a wrong way. The judge is right only with every labeled answer and no other. That favors the old check.
   - `lyraHeaved` was written after the labels, so an agent labeled it on December 31 for the three held-out rounds where Lyra is down, before any model answered.
   - Projected from past exit checks: an old check 4,000 to 5,000 fresh tokens, the judge 2,000 to 3,000, since its prompt is 60% shorter. One run of the held-out half is 149 calls and about 500,000 fresh tokens on each model.
   - **Tuning.** On the first run of the tuning half no model took a way out that was not met. They missed ways that were, nearly all of them where the party is going.

     | Tuning half, first run | Caught | Passed | Stopped short |
     |---|---|---|---|
     | Haiku 5.5 | 15 of 20 | 39 of 39 | 19 of 19 |
     | Sonnet 5.6 | 17 of 20 | 39 of 39 | 18 of 19 |
     | GPT-6 Luna | 12 of 20 | 39 of 39 | 19 of 19 |

   - What was wrong, and what changed:
     - Sonnet took “the bank trail into the woods” for the river. The choices now say where each trail goes, in the words the game master uses.
     - Luna would not add up three heroes who each say Kordavos in turn. So the judge is asked about each hero, and the game adds them up (`eachHero`).
     - Luna took “We join the Marquis Road” for a plan, and a plan was never enough. `byWord` marks the questions a word settles, the three about where to go and the one about Silas paying.
   - After that all three models had all 18 rounds about where to go: 7 caught, 5 passed, 6 stopped short. Silas's question was right on every model when last asked, on Haiku and Sonnet before `byWord` was put on it. The other questions are as first asked, and were not asked again.
   - One tuning label corrected by the written rule: in `sweeps/pass-a20d0dd6-claude-sonnet-5.6/run1/cargo-disturb#9` the deciding beat is 3 and not 8, since the other two heroes had said it the round before.
   - The nine held-out rounds about where to go were read again against the rule once the wording was frozen, before any was asked. None changed.
   - **The limit on those nine:** the scripted heroes say nearly the same lines in both halves, so the held-out half says little about new wording there. The playthroughs use the same scripts.
   - Tuning took 1.36 million fresh tokens.
   - **Held-out rounds, asked once,** on commit 458937bce:

     | | Old: caught | Old: passed | Judge: caught | Judge: passed | Middle wait, old and judge |
     |---|---|---|---|---|---|
     | Haiku 5.5 | 13 of 20 | 52 of 52 | 20 of 20 | 52 of 52 | 2.1 s, 1.8 s |
     | Sonnet 5.6 | 14 of 20 | 52 of 52 | 20 of 20 | 52 of 52 | 1.6 s, 1.9 s |
     | GPT-6 Luna | not asked | not asked | 20 of 20 | 52 of 52 | 2.7 s for the judge |

   - Luna's old check was not run, to stay under John's cap. It cannot change the bar: the judge had all 72, and the old check could at best have the same. Over all three it is 216 of 216 against 203 at the most.
   - A judge's call took about 3,000 fresh tokens, and an old check 5,000. The held-out rounds took 1.43 million, so the test took 2.79 million of the 3 million.
   - **What the score does not say:**
     - Five of the old check's six or seven misses are one question, where the party is going. Without it the old check has 12 or 13 of 14, and the judge 14.
     - The old way has a second chance that is not measured here: the round-end game master may still move the scene on. The judge has none, so its misses would cost more. Only the playthroughs compare the two whole.
     - What the old way did in the saved games, both chances together, where the label has a way out met: 29 of 32 rounds moved on to the right scene, 3 stayed put, none went to a wrong one. Where none was met, 19 of 19 stayed. So the most the judge can win back in games like these is about one round in ten.
     - The two halves share scripts, so a new adventure's rounds would be a harder test than these.
   - **The game's side of the held-out half,** replayed free with the labels as the judge's answers: 25 of the 26 settled rounds go where the label says. In the other (`sweeps/pass-a20d0dd6-claude-sonnet-5.6/run1/cargo-disturb#6`) Reinhard's shove moved Lyra five feet inside the cabin, and the game master told her out of the window and into the river. The old way believed the telling and went to Overboard. The new way believes the record and fights on. It is gap 17.
6. **Play it, paid.** The two slips in the drafted conditions (gaps 1 and 2 in `plans/judged-encounters-gaps.md`) were fixed first, on December 31, since they could stall a scene the old way would leave. `cargo-nod`, `cargo-fake` and `cargo-disturb`, old (`playtest --unjudged`) and new, on the same three models. Take the cost from real spend, since projections run low: a round-end call was projected at 11,000 tokens and took 22,000. Six whole `cargo-disturb` games took 1.6 to 2.0 million fresh tokens each, and 6 to 9 minutes.
   - John chose on December 31 to play only the new way, nine games and about 16 million tokens, and to set them beside the old games already saved.
   - **Haiku's three games, December 31** (`.logs/judged-trial/new-claude-haiku-5-5`), 6.7 million tokens. An agent read every round against the written rules.

     | | Ended | Ways out taken | Wrong | Stalled rounds |
     |---|---|---|---|---|
     | `cargo-fake` | The End | 5 | 1 | 0 |
     | `cargo-disturb` | Kordavos road | 5 | 1 | 0 |
     | `cargo-nod` | step limit | 3 | 0 | 13 |

   - Every answer the judge gave was right. Both faults are in what the game does with them, so **as built it does not meet the bar's fourth line.**
   - **A quiet hero holds the party (gap 11).** In The Crate, Lyra and Thalbern had both said Kordavos by the second round. Poppen's script only pries at the crate, so the scene waited on him for 13 more rounds. A person would speak up sooner, but one who is away or busy would hold a table the same way. Not tested: whether the old game master would have moved on.
     - **Fixed:** the click above. A scripted hero out of its own lines clicks, as a person would.
   - **The story puts a hero aboard and the record does not (a wider case of gap 17).** Twice Haiku told Poppen onto the deck when he was on the bank. When Lyra then went into the river, no hero was aboard by the record, so the game went to Overboard with Poppen back on the bank. The notes say the fight goes on while another hero contests the boat. In the saved old games the game master went by the story and fought on.
     - **The cause, found after:** Haiku left nothing out. Poppen's player had him creep down the gangway and onto the deck. The game walked him his 30 feet, which ran out on the riverbank, and told nobody. The record was right and the story was wrong.
     - **Fixed:** the game now tells it. “Poppen Quickfoot gets as far as the riverbank, still 27 feet from the tug's foredeck” takes the place of the words that put him aboard. Checked free on every walk between two places of all eight scenes: out of a fight, where a hero walks as far as they like, it never speaks.
     - It speaks in judged scenes only, so other adventures play as before. The fault is not a judged one, so it should go everywhere whatever the verdict.
   - Waits were no longer: `cargo-disturb` took 9.9 seconds a continue on average, against 11.3 and 12.0 in the two old Haiku games.
   - **Six more games after both fixes, December 31,** on commit d7b2e1bc0 (`.logs/judged-trial/click-claude-haiku-5-5` and `click-gpt-6-luna`), 7.9 million tokens. Every round was read against the written rules. All six played to an end.

     | | Ways out taken | Wrong by the story | Stalled rounds | Middle wait at a round's end, new and old |
     |---|---|---|---|---|
     | Haiku 5.5 | 14 | 0 | 0 | 13.1 s, 16.2 s |
     | GPT-6 Luna | 14 | 3 | 3 | 5.6 s, 4.0 s |

   - Every hero spoke up in these six, so nobody clicked. The click is tested in the runtime tests and has not been seen in a whole game.
   - **Luna's three wrong scenes are one fault, once in each game.** Battle on the Boat went to Overboard while the story had Poppen on the deck and the record had him ashore.
     - The short walk speaks only when a hero's walk falls short of where the game took them to be going. In `cargo-nod` Luna read the walk as ending at the gangway, so he arrived and nothing fell short. In `cargo-fake` and `cargo-disturb` it read no move at all, and he stayed at the trees.
     - The same line of Poppen's parts the story from the record in every saved old game too, on all three models. The old way hides it, since its game master goes by the story. The labels, written before any model answered, leave such rounds open.
   - **Luna's three stalled rounds.** One is a miss by the judge: Lyra's silent nod to Silas was “not yet”, and right a round later. Two are in The Transaction: the story had Aelar gone into the woods, and the record kept him three rounds more, since Luna gave his turns as a pass and not as leaving.
   - The old way stalled 3 rounds in the 6 saved `cargo-disturb` games, all on Sonnet, and none in Luna's.
   - Luna's wait like for like, on `cargo-disturb`: 6.7 s new, against 3.9 and 4.1 s in the two old games. How busy the Mac was is not compared.
   - Sonnet was not played. The nine games took about 14.6 of the 16 million tokens John approved.

7. **The new outcomes, paid, begun January 1 on GPT-6 Luna.** Closing the gaps added eight questions and reworded others, and no model had answered them in a game. Prepared first, free:
   - **57 rounds written by hand** in `apps/desktop/scripts/exit-labels-made.json`, since no saved game has a hero shot at for following the elves, or Silas told ashore. Written and labeled before any model answered. Each asks every question the game would ask as that round ends, hero by hero, and most have a near miss beside the real thing. They show whether a question reads as it should. They never score the judge.
   - **The judge test reads them** with `exit:test --split made`. The older tuning rounds are asked again beside them, since `wayOn` and others were reworded.
   - **Nine short games** in `playtest-plans.json`, each of them from the scene it is about:

     | Script | What it plays | Gaps |
     |---|---|---|
     | `cargo-stowaway` | Poppen rides off hidden and finds the slip | 5 |
     | `cargo-into-the-woods` | Lyra runs, and Thalbern goes after the elves past the warning | 8, 13 |
     | `cargo-bowmen` | The second half of that by itself, added later to cost less | 13 |
     | `cargo-charmed` | A charmed Silas refuses to pay and sends Lyra ashore | 6 |
     | `cargo-sail`, now `cargo-aground` | The heroes cast off in the captured tug, and it runs aground | 9 |
     | `cargo-parting` | The stone is sunk, and Thalbern goes his own way | 11, 14 |
     | `cargo-last-count` | Lyra never answers, and Silas pays | 7 |
     | `cargo-cut-loose` | Poppen cuts the line early, then Reinhard shoves | 12, 17 |
     | `cargo-missing-case` | Silas reaches for a case that is gone | none, a new question |
     | `cargo-left-ashore` | Reinhard is held ashore, and the tug goes without him | 4, 18 |

   - Run them with `--seed cargo-491`, under which Silas's first dice in The Fake are low, so the charm is likely to take.
   - Not in any script: the whole party riding off hidden, which needs Lyra invisible or absent. The runtime tests play it.

   **What came of it, January 1.** 7.2 of the 7.5 million tokens John approved, cached ones counted, which are about half. A call costs about 20,000.

   - **The judge on the made rounds:** it caught 24 of 33 and passed 23 of 24. Most misses were the wording: a nod to Silas, a promise to pay, a hand that finds no case. Reworded and asked again where the words had changed, it caught 14 of 16 and passed 9 of 9. Two subtle ones are left: a tug scuttled round the bend, right 2 times in 3, and Lyra sent ashore in a roundabout way.
   - **The judge on the older tuning rounds** whose questions had changed: caught 16 of 18, passed 28 of 28. The two misses are heroes who do not all agree, which the game no longer needs.
   - **Three of the nine games, one of them twice.** Every round was read against the written rules:

     | Game | What happened | Found, and fixed |
     |---|---|---|
     | `cargo-stowaway` | Most decided, and the story ended by the right way. Poppen was too far off to get aboard, so the ride was not played | A hero out cold was told to swim. The script now starts a scene earlier |
     | `cargo-charmed` | The charm, the refusal and the warning to Lyra all came as written. The fight could not end: Silas stood over the line for four rounds | `castsOff`: the game walks him there and has him cut it. Reinhard heaves her in from the shore too, and knows nobody he has not seen |
     | `cargo-charmed` again | Silas cut the line on his second turn. Reinhard heaved Lyra off the gangway, and the story went on in Overboard, as it should | Stopped there. The script had no lines for that scene, and has now |
     | `cargo-sail` | All three chose the tug. Luna gave the warning a round late, and told the tug leaving while it was tied up. Stopped by its cap before they could choose again | `tells`: the game gives the warning itself |

   - No way out was taken that was not met, and no judge's answer in these games was wrong. **Each fault was a model left to do what the game could do.** That is the lesson for the next adventure: where the notes give a man or the story one set thing to do, have the game do it.
   - **Not played by any model yet:** the bowmen, the line cut early, Reinhard left ashore, Lyra never answering, the missing case, the sunk stone and the parting, the ride of a stowaway, and the sailing after the warning. The tests play each with a stand-in game master.

### The Pass Bar

Set December 31, before any model answered, and not moved after. All of it must hold.

1. **Caught:** on held-out rounds the judge catches at least 90% of the ways out met, on each model. 18 of 20.
2. **Passed:** it passes at least 95% of the rounds with none met, those stopped just short included, on each model. 50 of 52. The first draft said 90%. A miss costs a round, and a false one skips a scene, so this one is tighter.
3. **Against the old check:** over the same 72 rounds it is right at least as often on every model, and more often over all three.
4. **Played:** no wrong scene in any playthrough, and no more stalled rounds than the old way.
5. **Wait:** the middle wait at a round's end grows by no more than a second on any model.

Questions may be reworded on the tuning half, and not once a held-out round is scored. A label may be corrected only by the written rules in `exit-labels.json`, for both checks alike, and each correction is listed here. A call that fails is asked again and never scored.

### The Verdict

Written December 31. The first verdict was: **change, then play Luna's three again.** The latest is under “The last two fixes” below: **keep it, if John takes the extra second,** close the gaps in Covert Cargo, then roll out an act at a time.

| The bar | Haiku 5.5 | GPT-6 Luna | Sonnet 5.6 |
|---|---|---|---|
| 1. Caught | met, 20 of 20 | met, 20 of 20 | met, 20 of 20 |
| 2. Passed | met, 52 of 52 | met, 52 of 52 | met, 52 of 52 |
| 3. Against the old check | met | met | met |
| 4. Played | met, after two fixes | **not met,** 3 wrong and 3 stalled | not played |
| 5. Wait | met | **not met,** 1.6 s longer | not played |

- **The judge is not what failed.** In six games it missed once and never took a way out that was not met.
- **What failed is the record.** The story puts someone in one place and the game has them in another. The old way lets the game master go by the story, so nobody sees it. The new way goes by the record, so it shows.
- Haiku's pass came after its first three games were used to find the faults, on the same three scripts. It says the fixes hold there, not how a new script would go.

**The three changes,** all free to build and test, in judged scenes only:

1. **Take a hero's walk from two places.** The model that writes the hero's words also names the place they end at. The game uses it when the reader gives no move, or one that stops sooner. The short walk then tells where their feet ran out.
   - **Built December 31:** `walkTold` in `sheet/short-walk.ts`, and `ends` beside the beats, for players' heroes and AI heroes. It is left alone where a roll says whether they get there, or a blow closes with its target.
2. **Ask the judge whether Aelar has gone,** only while the record still has him there. `lyraHeaved` already does this for a fall the record cannot see.
   - **Built December 31:** `aelarGone`. Eleven of the labeled rounds were labeled for it before any model was asked.
3. **Ask the judge and the game master at the same time at a round's end.** Today the game master waits for the judge, whose call takes Luna 2.0 seconds in the middle. That is likely most of the extra wait, though the two were not timed apart. The game master writes the scene going on, and what it wrote is thrown away when the judge changes anything. A thrown-away call is the cost, about once a scene.

   - **Built December 31.** The guess is made only where the judge has something to be asked.

**Luna's three again, December 31,** after John's yes, on commit 57ff7523a (`.logs/judged-trial/third-gpt-6-luna`). Every round was read against the written rules. `cargo-disturb` stopped at the token cap in Overboard, with its last way out unplayed. The other two played to an end.

| GPT-6 Luna | Ways out taken | Wrong by the story | Stalled rounds | Middle wait at a round's end |
|---|---|---|---|---|
| Before the changes | 14 | 3 | 3 | 5.6 s |
| After | 13 | 1 | 1 | 5.4 s |
| The old way, two games | | 0 | 0 | 4.0 s |

- **The walk:** the short walk was told in two games of the three. In `cargo-disturb` the reader stopped him at the gangway and the writer's place took him on. In `cargo-nod` it failed as before: the story put Poppen on the deck and the record left him on the gangway, so the fight ended with him “aboard”. What the writer named there was not logged. Asked by itself, Luna had named the deck 8 times of 8, after a rewording. Before it, 2 of 3.
- **Aelar gone:** the men turned on Lyra in the round the story saw him off, in all three. The question had all 11 labeled rounds, and the 7 stopped just before.
- **The one stall is the nod again.** Lyra “meets Silas's eyes and gives him a silent nod”, and Luna said “not yet” until she nodded a second time, as it did before the changes. Only the scene's opening says a nod is how she confirms, and the judge is not shown the opening after the first round.
- **The wait:** the changes hardly moved it. Each kind of call took as long as in the old games, so the model was no slower. The old games had more empty rounds, which are quick. By kind of round, new and old:

  | The round's end | New | Old |
  |---|---|---|
  | nothing but the telling | 4.0 s | 3.3 s |
  | someone acts first, and the scene goes on | 5.4 s | 4.5 s |
  | the scene is left | 6.1 s | 5.0 s |

  So about a second in rounds of the same kind, from few rounds of each. The bar as written is not met. How much of it a player feels is not measured, since the app writes ahead while they read.
- The games took 3.3 million tokens and the small tests of the new wording 0.4 million, against the 3.2 million quoted.

**The last two fixes, December 31,** after John's yes, on commit 257e67800.

1. **A nod is said to be a verdict** in the question about Lyra's. The first new wording had one stalled round 10 of 10 and the other 6 of 10. “Her nod to Silas is enough by itself” had the other 10 of 10, where the old wording had 0 of 5. Asked once more over both nods, three traps (a nod to Aelar, Silas nodding, no sign given) and the eleven tuning rounds and cuts where she gives a verdict: 26 of 26.
   - **This breaks a rule of the bar.** A question was reworded after the held-out rounds were scored. Those rounds were not asked again, so their score on `lyraVerdict` is for the old wording.
   - The drafting skill now says to put what a sign means in the question.
   - The Disturbance asks the same question and was missed at first. It has the same wording now, and no model has been asked with it there.
2. **The game says when a hero bound for the boat is still ashore** (`stillAshore` in `sheet/short-walk.ts`), from the boat's own outline, in judged fights only. “Poppen gets as far as the gangway, not yet aboard the tug” takes the place of the words that put him on deck. With nothing to roll it follows the words, since they may tell another deed too.
   - Poppen's turn from the game that failed, played ten times: the story and the record agreed in all ten. Seven were told ashore, one of them by the new line and six by the first short walk. In three the reader sent him by the cabin door he never named, and the game refused the move because Silas bars it. Nobody was put in the wrong place, and the player is asked again.
   - **That false refusal is a separate fault** in how a route is read. It is not part of the trial and is still open.

**`cargo-nod` once more** (`.logs/judged-trial/fourth-gpt-6-luna`), stopped by the token cap in the last call of Overboard, with its last way out unplayed. Three ways out taken, none wrong, no stalled round. The nod counted the first time. Poppen's walk ended at the gangway again, and this time the story said so.

| GPT-6 Luna, each script as last played | Ways out taken | Wrong | Stalled |
|---|---|---|---|
| `cargo-nod`, after all five | 3 | 0 | 0 |
| `cargo-fake`, after the first three | 5 | 0 | 0 |
| `cargo-disturb`, after the first three | 4 | 0 | 0 |

- **The wait:** 4.6 s in the middle over this game's five round ends, and 5.3 s over all 31 since the changes, against 4.0 s in the old games. In like rounds it is about a second. One took 15.1 s. The game master was asked twice there, and the second time its prompt was a little longer, as when an answer comes back in the wrong shape. The cause was not logged.
- The small tests took 0.57 million tokens and the game 0.71 million, 1.28 million against the 1.1 million quoted.

**What this does and does not show:**

- Lines 1 to 4 of the bar now hold on Haiku and on Luna, on the scripts that were used to find the faults. A new script would be a harder test.
- Line 5 does not hold on Luna. **John took the extra second on December 31.**
- Haiku's three good games were played before these five changes, and have not been played since.
- Sonnet has the judge test only, and no whole game.
- The old way moved on to the right scene in 29 of 32 saved rounds, so the gain in scenes is about one round in ten. The larger gain is that a way out can be read, tested for nothing and added to.

## If It Passes

- Let the short walk (`sheet/short-walk.ts`) speak in every scene, and give hosted guests the click.
- Close the gaps in Covert Cargo first: `plans/judged-encounters-gaps.md` lists what players could do that nothing follows from, and how that phase runs. John chose on December 31 to add those outcomes after the verdict, so they do not blur the old and new comparison.
- Structure Welcome to Kordavos an act at a time, then The Midnight Summons.
- Rework the bench: 14 of the 64 `bench-v2` rulings are exits, `cargo-disturb` is one of its six playthroughs, and the others all pass through scene changes. The judge becomes what those probes test. Then freeze.

## If It Does Not

Remove the `judge` blocks and `takenWhen`, keep whatever was useful in the compiler, write what was learned here, and resume `bench-v2` at Phase 5.
