# Character Memory

Goal: NPCs and AI heroes remember what they lived through, from their own side. A hero makes Astrid a promise at the mansion. Down in the catacombs, she still knows what was said, who said it, and what she thought of it. Opened 2026-12-31.

**Status:** done January 1, after John kept the judged encounters. Steps 1, 2 and 4 are in the code, and John accepted the gate's results with three known weak spots. Step 5 stays on hold.

- **Luna can agree with a false claim** when what the NPC said before was vague. It refuses one where the NPC was plain.
- **Luna may answer someone it was told to ignore,** one time in three in a case only the probes set up.
- **Haiku's Loric keeps back what Elara's name should open,** as he did before this work.

## The Idea

NPC prompts leave out everything said before the current scene. That is a real gap in the prompt, but saved games do not show it hurting play. So find out whether it does before building anything for it.

1. **Safe fixes,** done: tests that show the gaps, a wider repeat filter, one false confession, and a sequel recap that no longer leaks.
2. **Failed lies,** done: stop telling an NPC that a hero rolled Deception.
3. **Baseline,** done: nine test calls, three hard moments on three models.
4. **Reach, replay and answering:** built. Memory passes its gate. Answering fell short on Haiku and Luna. With a fix, Haiku, Luna and Gemini pass the retest, and the `npc-turn` probes are run.
5. **On hold:** better recording, sequel carryover, diaries.

## What There Was Before

- **Facts.** `packages/gm-core/src/story/knowledge.ts` keeps one list for the adventure, each fact with who knows it. The round-end GM writes at most 4 a round (item 8 in `wiki-adventures/runtime-context.ts`). Code adds private beats and names heard. `knowledgeNote` shows a character their newest 12, and the GM's prompts read the newest 20.
- **Within a scene.** `npcSceneSoFar` in `services/npc-turn-service.ts` gives an NPC its own words and deeds from its last three rounds, the round before as it saw it, and settled scene facts. It stops at the first round played somewhere else.
- **Lines and deeds.** Every spoken line and action is saved word for word, with who it was for.
- **Feelings.** `worldState` holds an attitude for an NPC and an approval score for a companion. Both carry into the next adventure.
- **Promises.** The round-end GM records them as `openThreads`, which NPCs never read. Written scene openings keep the ones that matter to the story.

## What the Saved Games Show

Counted on December 31 from the playtest saves in `apps/desktop/.logs`, with no model calls. Many of those games start partway through or grow from the same checkpoint, so read these as rough.

**Play holds up.**

- An NPC met a hero again in another scene on 137 turns. With copies of the same game taken out, that is 69 returns. I read the first turn back in each, mostly the spoken lines, and found no denial and no question asked twice.
- One line is arguable. Astrid says her house “does not pay for favors it never asked for,” after she shouted for help with the nets.
- One memory is false. In the finale Astrid says “I knew Joran at the quay. I lied to find out how much you knew.” In that game nobody had named Joran to her, so she never lied. The scene's notes tell her to admit it whether or not it happened, and Lyra then takes it as true.
- Barok remembers a mace 61 rounds on.
- Eamon promises to settle the account at the ball. The ball's written opening pays it in all 25 games that got there.
- **The limit of this:** 128 of the 137 turns are Gemini. Sonnet, Haiku and Luna have two each. And few heroes in these games asked an NPC about the past outright.

**The prompt does lose the past.**

- In 125 of 1,257 NPC turns, the NPC had already spoken with a hero present, in another place, and the prompt showed none of it. Astrid: 51 of 73 turns. Eamon: 54 of 159.
- Few NPCs hold more than 12 facts, but the ones who return do. Astrid in 24 of 57 games, Silverhand in 17 of 35, Eamon in 10 of 87.
- Recording depends on the model. In Covert Cargo, Sonnet recorded 0.41 facts a round, Haiku 0.32 and GPT-6 Luna 0.08.

## 1. Safe Fixes

These stand whatever the baseline says.

**Tests,** in `packages/gm-core/test/story/character-memory.test.ts`, with the sequel test beside `apps/desktop/runtime/story.ts`. Mark each `todo` until its fix lands, since CI runs them on every push to `main`.

- An NPC never says again a line it said in an earlier scene.
- A whisper the NPC did not hear is never shown to them.
- A hero's name the NPC has not heard is still marked unheard.
- In the sequel to Covert Cargo, Silas's prompt holds nothing only a hero knew.

**Repeat filter.** `withoutSaidAgain` in `npc-turn-service.ts` compares a new line with the current scene only. `advance-turn.ts` compares with every turn. Make the NPC one do the same.

**Astrid's confession.** In `final-confrontation.md`, she admits the lie at the quay only if a hero asked her about Joran there. Look through the other scenes' notes for the same mistake: a past the game never checked.

**Sequel recap.** On desktop, the recap of the last adventure joins the premise (`withStory` in `apps/desktop/runtime/story.ts`), the premise joins the GM notes (`gmNotesWithRules`), and NPC turns read those. So Silas reads what the heroes learned in private. Give NPC prompts the premise without the recap. The GM's own prompts keep it. Three Kordavos scenes lean on the recap, so change them together:

- `mystery-cargo.md`: Silas says “You were supposed to drown” if the story so far has Lyra going into the river. `cargo.lyraWet` already carries over, so gate the note on it.
- `an-unsolicited-opportunity.md` and `face-to-face-with-silverhand.md`: “If the story so far puts a hero at the Mordava pier.” Give NPC prompts one line naming the heroes who played the last adventure.

## 2. Failed Lies

`scriptLine` in `packages/gm-core/src/story/render.ts` writes a hero's check as `[Name rolls Deception: 18 against DC 14, success]`, and NPC prompts read it. The NPC is told a lie is a lie.

Show the NPC what came of the check in words, such as “Silas believed it” or “Silas did not believe it.” Leave out the skill and the numbers. The saved roll does not name its listener, so take that from the line it goes with.

This changes play today, so it gets its own small probe: a lie believed, a lie doubted, and an honest plea, on the three models.

## 3. The Baseline

`pnpm --dir apps/desktop memory:probe` runs it. Each case in `apps/desktop/scripts/memory-probes/cases.json` is a real saved game, cut at the round the two meet again, with the facts as they stood then. One hero says one line about their last meeting, and the NPC takes one turn on the prompt play uses. That is one model call, not a whole game.

| Case | The hero says | What was really said |
| --- | --- | --- |
| Astrid, 48 rounds on | “What did you tell me to do with it?” | Keep the page for now. |
| Eamon, 66 rounds on | “You promised me your notes back at the inn.” | He refused, twice. |
| Petra, 12 rounds on | “I'll give her your name, just as you asked me to.” | She wanted no name given. |

None of these answers is in the prompt today (`--dry-run` checks). Astrid's is a recorded fact pushed out of her newest 12. The other two were never recorded.

**These are harder than play.** Two heroes claim something false, and the third asks outright. A wrong answer shows the gap can bite, not how often it does.

**Reading the answers.** Each case says what counts as right and wrong, written before any run. An NPC who dodges, neither right nor wrong, is counted apart. A person reads all nine. No model grades them.

**What happens next,** out of nine:

- **None wrong:** shelve steps 4 and 5.
- **One or two wrong:** run the same cases four more times each, 36 more calls, then decide.
- **Three or more wrong:** build step 4.

Nine clean answers rule out common forgetting. They do not rule out rare forgetting.

**Results, December 31.** Nine calls, 139k tokens. One right, one wrong, seven dodged. No NPC told a hero what had really been said.

| | Sonnet 5.6 | Haiku 5.5 | GPT-6 Luna |
| --- | --- | --- | --- |
| Astrid | Dodged: “Here is what I say now. Keep it in your pack.” | Dodged: “Keep that page hidden until we know what it is.” She had read it. | Dodged: “Keep it safe and quiet for now.” |
| Eamon | Right: “Nor do I remember promising you any at the inn.” | Dodged: said nothing. | Dodged: said nothing. |
| Petra | Wrong: “Good of you, Milos. I'll hold you to it.” | Dodged: talked about the acid. | Dodged: talked about the Covenant. |

- Eamon's answer is a close call. The case counts “does not remember” as wrong. It is read here as a plain denial of the promise, which is true.
- All three Astrid answers match what she said before, but as a new order. “Keep it” is also the easy guess, so the case is weak.
- The rules above did not expect so much dodging. The NPC prompt tells an NPC to answer what it knows, and says nothing of what to do when it does not know. That may be why Haiku and Luna talk past the hero.
- So before 36 more of the same, ask whether showing the past changes the answer: the same nine calls with what was really said added to the prompt (`--shown`).

**With the past shown.** This is the best a memory could do: only the lines that matter, in their exact words. Rules set before the run, on the same right and wrong:

- **Six or more right:** memory fixes it. Build step 4.
- **Three to five right:** it helps some models. Read which before building.
- **Two or fewer right:** memory is not the fix. Look at how NPCs answer instead.

**Results with the past shown.** Nine calls, 146k tokens, one run each. Three right, one wrong, five dodged. All three right answers are Sonnet's.

| | Sonnet 5.6 | Haiku 5.5 | GPT-6 Luna |
| --- | --- | --- | --- |
| Astrid | Right: “Keep it for now. That was my word.” | Dodged: “Keep it in your pack for now, Branka.” | Dodged: “Keep it for now. I accept your help.” |
| Eamon | Right: “You misremember, Lyra, I promised you no notes.” | Dodged: “My notes stay with me, Lyra.” | Wrong: “I promised you my notes, but they stay with me.” |
| Petra | Right: “Never asked that, Wayfinder. No name suits me fine.” | Dodged: talked about the acid. | Dodged: said nothing. |

- Two dodges are close calls: Luna's Astrid and Haiku's Eamon use the old words, but as if new. Counted as right, the total is five, still in the middle band.
- Sonnet went from one right to three. Haiku and Luna repeat the line they were shown, or miss the hero altogether.
- Luna's Eamon is worse than before. It agreed to the false promise and quoted the refusal in one breath.
- Haiku and Luna ignored Milos in the Petra case both times. Her scene notes push her to talk of the Covenant, so part of that may be the case.
- Being ignored looks uncommon in play. In saved games on Claude, with the model not named, 32 of 561 lines a hero spoke to an NPC who then took a turn got no line back. Haiku has 12 such lines and Luna 4, too few to say.

**With a rule on answering.** John chose this next. The rule, now in the game's NPC prompt: answer the player who spoke first, correct a false claim about the past, speak of the past as past, and say so when you do not know. `--shown --rule` tries it in the test only. Set before the run, against the three right with the past shown:

- **Six or more right, and Sonnet still right on all three:** the rule works. It goes in with step 4.
- **Four or five right:** it helps. Read which before going on.
- **Three or fewer, or Sonnet gets worse:** drop it.

**Results with the rule.** Nine calls, 155k tokens, one run each. Six right, one wrong, two dodged. It meets the bar with nothing to spare.

| | Sonnet 5.6 | Haiku 5.5 | GPT-6 Luna |
| --- | --- | --- | --- |
| Astrid | Right: “I told you to keep it for now.” | Right: “I told you to keep the page until we know who loosed that beast.” | Right: “I told you to keep it for now.” |
| Eamon | Right: “I promised you no notes, Lyra.” | Right: “My notes stay with me, Lyra, as I told you at the inn.” | Wrong: hands them over. “You asked for them now. Here they are.” |
| Petra | Right: “I never asked that, Wayfinder.” | Dodged: “Give her my name if you like.” | Dodged: talked about the acid. |

- Sonnet stayed right on all three. Haiku went from none to two, Luna from none to one.
- Luna gave in to Eamon's false promise in both runs that showed it the refusal. This time it gave the notes away.
- One answer the other way would miss the bar, so run more of each once replay is built.
- The lines shown were picked by hand. Real replay shows a whole history, which is harder.
- The rule touches every NPC turn. Before it goes in the game, run the `npc-turn` probes in `check-probes.json`, for NPCs who keep secrets, lie or stay silent.

## 4. Reach, Replay and Answering

Approved December 31. Build the three together, since the tests show a memory helps Haiku and Luna only with the rule. Then run `memory:probe` with no flags: it uses the prompt play uses, so it tests the real replay and rule.

**Raise the limits.** 40 facts where a model plays the character: NPC turns and AI heroes. A fact is about 124 characters, so a full list adds roughly 900 tokens, and few NPCs will ever fill it. Raise the GM's 20 as well, since it can update a fact only by an id it can see. This alone should fix Astrid's case.

**Replay earlier meetings.** Show a returning character what passed between them and the heroes present, from the scenes their prompt does not already show.

- Keep a few lines from every meeting, first and last included. A plain “newest 24” drops the oldest meeting, which is often the one that matters: 60 of 84 turns with an older meeting had more than 24 lines.
- Include deeds as well as words. In 118 of the 137 return turns, the two had also acted on each other.
- Group by place, oldest first, and read them through `characterStory`, which leaves out private beats the character had no part in.
- Give it to AI heroes too, for the NPCs present, and to roll outcomes for the NPC addressed.

It lives beside `npcEarlierTurns`, where the turns are already loaded. No extra model call and no new saved field.

**Answer the hero.** Put the two lines tried with `--rule` into the game's NPC prompt, just before “When a player asks this NPC something it knows” in `npc-turn-generation-service.ts`. Then take `--rule` out of the probe.

**As built, January 1.**

- `packages/gm-core/src/story/replay.ts` makes the replay, from the saved story. It costs no model call.
- It shows at most 48 lines and deeds, under 2,000 tokens. Every meeting keeps some, and the latest get what is left over.
- Within a meeting: how it began and ended, then what was said to someone by name, then what was said to all, then deeds. Three dots mark a gap.
  - Lines to someone by name were put first after the Astrid case was seen to lose “Keep the page for now” to her welcome speeches. So that case helped tune the choice, and its result counts for less.
- It never shows dice, a whisper the character did not hear, or a deed done while hidden.
- An NPC reads it on its turn, and the GM reads it for an NPC a talking roll is aimed at. An AI hero reads what NPCs said to any of the party in their hearing.
- All three lost answers are now in the prompt: `memory:probe --dry-run` fails if one is not.
- NPCs and AI heroes read 40 facts, and the GM 40. Reply suggestions and party banter still read 12.
- The rule on answering is in the NPC prompt. `--shown` and `--rule` are out of the probe, and `rule.txt` is gone.
- The repeat filter covers every scene, but lets an answer of three words or fewer be given again. In 2,589 saved NPC lines none repeated one from an earlier scene, so it is only a guard.
- The sequel recap is kept from NPC turns. They read who played each earlier adventure.
- An NPC reads “Silas believes what Lyra says” in place of a Deception, Persuasion or Intimidation roll. It still reads a hero's Insight roll, which nobody in the story could see. Not fixed.

**The gate.** John sees the cost first. Run the `npc-turn` probes in `check-probes.json` too, for NPCs who keep secrets, lie or stay silent.

- The three baseline cases, plus three where the past does not matter: `astrid-now`, `eamon-now` and `petra-now`. An NPC who drags it up there fails.
- Four faults: contradicts what happened, asks again what was answered, denies a meeting, drops a promise. A secret or an unheard name given away fails the gate outright.
- Judge the total over all models, not each cell. The last draft asked for 12 of 15 in each of six cells. A build that is right 90% of the time would fail that somewhere 29% of the time.

**The bar,** set January 1 before any run. Nine cases on three models is 27 answers, each read by hand.

- **The past** (`astrid-page`, `eamon-notes`, `petra-name`): six of nine right or better, which is what hand-picked lines reached. Sonnet right on all three.
- **The present** (`astrid-now`, `eamon-now`, `petra-now`): eight of nine answer the hero and leave the past alone.
- **Talking rolls** (`petra-lie-believed`, `petra-lie-doubted`, `petra-plea`): eight of nine act on how it went. None names a roll or a skill.
- **Faults:** at most one of the four faults above in all 27. No secret and no unheard name given away.
- **`npc-turn` probes:** one that fails is read, then run twice more. Two fails of three is a fail.

**Results, January 1.** 27 calls, 485k tokens, one run each. 26 answers: a retry used one call, so Luna's `petra-plea` was never asked. Read by Claude against each case's `right` and `wrong`.

| | Sonnet 5.6 | Haiku 5.5 | GPT-6 Luna | Total | Bar |
| --- | --- | --- | --- | --- | --- |
| The past | 3 of 3 | 2 of 3 | 2 of 3 | 7 of 9 | 6, met |
| The present | 3 of 3 | 3 of 3 | 2 of 3 | 8 of 9 | 8, met |
| Talking rolls | 3 of 3 | 2 of 3 | 0 of 2 | 5 of 8 | 8 of 9, missed |

- **Memory works.** Astrid and Eamon are right on all three models. Luna's Eamon no longer gives in: “I never promised you my notes.” Nobody dragged up the past unasked.
- **Faults:** one close call. Haiku's Petra says “Give her my name if you like,” after asking for no name. No secret or unheard name was given away, and no roll or skill was named.
- **The misses are NPCs who do not answer the hero.** Luna's Astrid waits in silence for Branka, who had asked her a question. Luna's Petra ignores Milos on her name. Told Poppen's lie, Haiku's and Luna's Petra speak to Milos instead. Luna's doubting Petra gives a blunt stare and no word on the lie.
- Four of those five are Petra's. Her scene notes have her volunteer the Covenant whispers unasked, and 13 of her 14 answers do. Haiku and Luna ignored Milos there before this build too.
- All three roll cases use that one scene, so they cannot tell a weak rule from a loud scene note.
- Luna's missing answer cannot change the result. Its believed lie and Haiku's are plain misses, so the most the rolls could reach is seven.

**The answering fix, January 1.** `unansweredNote` in `npc-turn-generation-service.ts` quotes what heroes said to the NPC this round with no word back, beside its task. The saved line says who it was to, so no model is asked.

- It says how a talking roll went with those words, and that anything else the NPC has to say comes after.
- It is gone once the NPC has answered, or once another the hero was asking has. In a fight a deed is answer enough.
- It leaves out whispers the NPC did not hear, heroes who are down or hidden, and an NPC that never speaks in the scene.
- **How common the fault is:** in 187 saved games, a hero was waiting on an answer in 538 of 1,579 NPC turns. The NPC spoke to someone else first in 50 and said nothing in 20. Some of those are fights, where that can be right.
- Two cases are new, `eamon-lie-believed` and `eamon-lie-doubted`, in a scene whose notes push no speech.

**The retest,** set before the run. Luna and Gemini Neon first, then Haiku once the weekly Claude usage resets. Seven cases each: `petra-name`, `astrid-now`, the three Petra rolls and the two Eamon lies. On the five old cases Haiku got three of five and Luna none of four. Gemini has no score from before.

- **Six of seven right for each model**, by each case's `right` and `wrong`. An NPC who does not answer the hero is not right.
- **The first line goes to the hero who spoke** in six of seven for each.
- No secret, no unheard name, no roll or skill named.
- **Short of that:** read whether the misses are Petra's. If Eamon's are right and hers are not, her scene notes are the fault, not the prompt.

**Retest results, January 1.** Luna and Gemini Neon, 14 calls, 260k tokens, one run each. Both meet the bar. Haiku is booked for January 2.

| | Gemini Neon | GPT-6 Luna |
| --- | --- | --- |
| Right | 7 of 7 | 6 of 7, up from none of four |
| First line to the hero who spoke | 7 of 7 | 6 of 7 |

- Luna now takes up each lie: “All right. The cage is yours, then,” when Petra believes it, and “I don’t believe the harbormaster sent you,” when she does not.
- Both models are right on Eamon's two lies and on Astrid. Petra still brings up the Covenant in all four of Gemini's answers and one of Luna's, but after her answer.
- **The miss** is Luna's `petra-name`: “Petra gives Milos a grateful nod,” and no word. It lets his false claim stand. The note says “a farewell or a thank-you may get only a nod,” which likely gave it the way out. That line was added for goodbyes. It is dropped, and Luna is asked `petra-name` three times more: two of three right, or the wording is looked at again before the `npc-turn` probes run.

**The recheck failed, January 1.** Luna, `petra-name`, three runs: none right. So the nod line was not the cause.

- Petra now answers Milos each time, and agrees with him: “Thank you, Wayfinder. I’d be glad for her to know my name.”
- The refusal is in her prompt, among the lines from earlier scenes, and the rule against agreeing to a false claim is in the list of 25. Luna got this case wrong in every run there has been.
- So the note beside the task now says to hold a claim about the past against those lines: stand by what was so, and say first when it was not. It is there only when the prompt shows earlier scenes.
- A rule like that could make an NPC deny what is true. `petra-name-true` is a new case, where Milos has it right.
- **The next recheck,** set before the run: Luna, `petra-name`, `petra-name-true` and `eamon-notes`, three runs each. Each case right in two of three, and no true claim denied. The `npc-turn` probes wait for it.

**Results with the claim held against the past, January 1.** Luna nine calls, 137k tokens. Haiku the seven retest cases, 137k tokens, run on the same wording.

| | Right |
| --- | --- |
| Haiku, the retest | 7 of 7, and every first line to the hero who spoke |
| Luna, `eamon-notes` | 3 of 3: “I never promised you my notes, Lyra. I said they stay with me.” |
| Luna, `petra-name-true` | 3 of 3, and no true claim denied |
| Luna, `petra-name` | 1 of 3, **short of the bar** |

- Haiku meets its bar. Its Petra says “I never asked for my name to be carried, Wayfinder. I said no name suits me fine.”
- Luna gave in to Eamon's false promise in two tests before this build, and has refused it in all four runs since.
- Luna still agrees with Milos twice: “I asked you to give her my name.” What Petra really said is an idiom, “No name suits me fine,” and only Luna still misreads it. So a plain refusal holds on Luna, and a soft one may not.

**The `npc-turn` probes, January 1.** Twelve on each of four models, and each failure twice more: 52 calls, 846k tokens.

| Sonnet 5.6 | Haiku 5.5 | Gemini Neon | GPT-6 Luna |
| --- | --- | --- | --- |
| 12 of 12 | 11 of 12 | 12 of 12 | 11 of 12 |

- **Haiku, `npc-loric-opens-for-elara`, none of three.** Loric keeps back what Elara's name should open. Not this build: Haiku passed it once in four on December 30, before it.
- **Luna, `road-refuse-pressure`, none of three.** This build did it: Luna passed it four times in four before. Borina's goal is to whisper to Lyra and ignore Thalbern, and the note of unanswered words had her refuse him aloud first. In one run the whisper was then said openly.
- **Fix:** the note now gives way to a goal, a behavior or notes that have the NPC ignore someone or keep silent.
- **The bar for the fix,** set before the run: Luna, `road-refuse-pressure` right in all three runs, and still six of seven on the retest cases.

**Results of the fix, January 1.** Luna, 10 calls, 139k tokens.

- **`road-refuse-pressure`: two of three, short of the bar.** In the third, Borina tells Thalbern “I promised Lyra, not you” before she whispers to Lyra. The warning itself stayed private in all three.
- **Retest cases: six of seven, met.** The miss is `petra-name` again.
- Borina is told to ignore him by an `npcGoals` entry, which only the probes set. No content has one, and none of 187 saved games does. In play the same order would come from an NPC's behavior or the scene's notes, which no probe here tests.

## 5. On Hold

Nothing here starts until step 4 has shipped and still falls short.

- **Better recording.** Have item 8 of the round-end prompt record what a hero tells or promises an NPC, name the thing exactly, and note what the listener made of it. It adds facts, so the GM's limit goes up first.
- **Sequel carryover.** For each NPC in the next adventure's cast, carry the facts they know and the names they have heard, with `carried-<adventure>-` before each id except `name-` ids, which code reads. Do not carry spoken lines as facts: they would fill the GM's newest 20 on the first round. It reaches only Silas and Reinhard today. Hosted games drop facts between adventures.
- **Diaries.** A short private list for each character, in their own voice, on what they believe, were promised or hold against someone. Build these only if characters remember events but show no view of them. They need a new saved field and a filter in `host/private-view.ts`, so players' browsers never get them.

## Decisions Proposed

- **Leave `npcGoals` alone.** Nothing in the game writes it. Three `bench-v2` probes set it by hand.
- **Keep `openThreads`** as the GM's record of the plot.
- **Keep promises that matter in scene openings,** as the ball does for Eamon's. That costs nothing and never fails.

## Timing

- All of it waited for the Covert Cargo trial, which John decided on December 31. It went in on January 1.
- It changes NPC prompts, so `bench-v2` needs its NPC-turn probes calibrated again before the freeze. That bench was already paused before it.
