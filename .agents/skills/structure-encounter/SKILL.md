---
name: structure-encounter
description: Read a D20 Adventures encounter's prose and write its judge block beside it, with what the game already tracks, what a judge model is asked, and what each answer causes. Use when asked to structure an encounter, add judged exits, write or revise a judge block or a takenWhen, or after editing the prose of an encounter that has one.
---

# Structure an Encounter

The prose stays as it is. You add frontmatter that says when each way out is taken, so the game decides it and the game master only tells it. The format and the reasons for it are in `plans/judged-encounters.md`. The types are in `packages/gm-core/src/story/judged.ts`.

Structure only the adventures John has asked for. Today that is Covert Cargo.

## 1. Read

- The whole encounter: its intro, GM notes, variants, `pockets`, `settableFlags`, `transitionRules` and Transitions.
- Each scene it leads to, as far as its intro, variants and `onEnter`. They say what must already be true.
- The scenes that lead here, and the flags in `adventure.md`.

## 2. Split each way out into clauses

Take each sentence under `## Transitions` and write down every clause, with the GM notes that add to it. Beside each clause write who can say whether it is true. Try these in order and stop at the first that fits.

1. **The world state:** `flag`, `notFlag`, `dead`, `standing`, `attitude`.
2. **The game's record of the scene:**

| Condition | True when |
| :-- | :-- |
| `out: <id>` | dead, down, fled, yielded or no longer in the scene |
| `attacked: <id>`, a list, or `"anyone"` | someone else attacked them this round, hit or miss |
| `aboard: <id>` or `"heroes"` | on the set's boat. `heroes` is any hero able to act |
| `ashore: <id>` or `"heroes"` | off the set's boat, on land or in the water |
| `hiddenAboard: "heroes"` | a hero able to act is aboard, and every one who is hides |
| `searched: <id>` or a list | one of them took the Search action this round and found nobody |
| `adriftFor: <n>` | the boat had been adrift for n rounds as this one opened |
| `pinned: <id>` | Grappled, Restrained or Incapacitated, so they cannot go anywhere |
| `inWater: <id>` | in the water now, or at any time this round |
| `has: { id, condition }` | under a condition, such as `charmed` |
| `roundAtLeast: <n>` | that many of the scene's rounds have been played out, so it comes true as round n ends |
| `roundOver: true` | everyone has had their turn this round. Every other condition is read after each one acts |

3. **The judge:** only what someone said, decided or was seen to do, which no record holds.

Never ask the judge what the first two can answer. All of those about a boat or the water need a set with a boat.

**The one exception: someone the scene sends away.** Where a way out waits on a person leaving, the story may see them off a round or more before the record does. Put a question beside the record in an `any`, such as `out: <id>` or `judged: aelarGone`. It is asked only while the record still has them there.

`roundAtLeast` is for an outside event, such as a fuse. Never put it on a way out that chooses for the players.

## 3. Write the questions

- One question for each thing decided, not one for each way out. Two answers to one decision are two `choices` of one question.
- Without `choices` a question is yes or no. "Not yet" is always there, and is the answer when unsure, so never list it.
- **Name the person.** "Lyra", not "someone" or "the heroes", when the prose means Lyra.
- **It stands alone.** The judge reads the story and not the GM notes. Put what it needs in the question.
- **Say what a sign means.** Where a nod or an agreed signal is an answer, the question says so. The scene's opening tells it too, but the judge sees that in the first round only.
- **Say what does not count,** where people will come close: a plan, a promise, a private thought, a half-kept bargain.
- Ask what happened, never where the story should go.
- **It must show before the round ends.** The game picks the way out first, and the game master tells the closing after. So a guard waving the party through as the scene closes is the outcome. Ask for what brings him to it.
- **Say what is enough,** and not only what is not. “It is chosen once {hero} says where they will go or sets out.”
- **Tell the choices apart in the words the scene will use.** Two trails that both leave the bank need where each one goes.
- Add `byWord: true` when someone's word settles it, such as an agreement or a choice of road. Without it the judge holds that a promise is not the deed.
- **Never ask whether the party has agreed.** Add `eachHero: true` and ask about `{hero}`, as in “Where has {hero} chosen to go?” The game asks it of each hero able to act and counts whether they agree. It is asked again each round, so it needs no `canChange`.
- Give a question with `eachHero` and `byWord` an `offer`: each choice in words that follow “Let’s”, such as `road: take the road to Kordavos`. Once one hero has chosen, a player who has not is shown it as a button. Say only what a player already knows, since they read it.
- Add `mostDecide: true` beside `offer` where every way the answers take ends the story, so that one hero cannot hold up the rest. Most of them then decide, and one who chose otherwise parts with an ending of their own. The party’s choice of road in The Crate has it. Where one of the answers goes on to another scene instead, such as waiting for nightfall, name it in `stays` with the ending of one who gives it while the rest set out. Nobody parts over it.
- Add `canChange: true` only for someone who can go back on it.
- Add `eachRider: true` and ask about `{hero}` only in a scene with `stowaways`, to learn whether a hero who rode off on the boat has left it. Overboard has one.
- Add `byGame: <condition>` to a yes or no question about an outside event the notes time, such as a boat casting off. The game answers yes as the round ends with it holding, since a model may put the event off for ever. Build it from `roundAtLeast` and what would stop it: `not: { attacked: "anyone" }`, those who must be up to do it, and `not: { judged: ... }` for a question on whether the heroes have prevented it. Nightfall at the Pier casts off this way.
- `from` is a sentence or a clause copied from the encounter's body or a variant's `gmNotes`, the one that makes the question matter.
- Six questions at most, and most scenes need one or two.

## 4. Write the conditions

- Every way out in Transitions gets a `transitionRules` entry with a `takenWhen`. Keep any `requires` and `sets` already there. `requires` says a way may be taken, `takenWhen` says it is.
- The first that holds wins, so order them. A fight goes before a deal, and a way that needs more goes before one that needs less.
- Put the clauses of the record beside the question in one `all`. The judge is not asked once the record has settled it.
- No scores and no counting. A way out opens on conditions.
- `sets` gives a flag its value whenever its condition holds as a round ends. Use it when the notes tell the game master to set a flag on something the game or the judge can see. The game master can then no longer set that flag here.
- Where the notes warn the players off a choice and let them make it all the same, ask whether they have heard the warning, and set a flag on a yes. The way out waits for that flag, so the round after is theirs. Where staying put is what takes it, put `roundOver: true` beside the flag, or the first to act ends their round. Add `reopens: { id, equals }` beside the `setFlags`, which takes back the choice they made before they knew. Do not count on a model to give the warning in time: add a second entry, for the choice made with no warning yet, with the same flag and `reopens`, and `tells` with the warning in the story's own words. The Crate has both.
- Where NPCs must be somewhere by a certain moment, add `moves: [{ who, to }]` beside `setFlags`, with `tells` to say so. The game walks them there as the flag is set, out of a fight and up to 60 feet. Nightfall at the Pier brings eight down the trail this way.
- Where the notes make going on certain death, and only where the author says so, add `deaths: [{ warned, goesOn, told, heard }]` beside `sets`. `warned` and `goesOn` are yes or no questions marked `eachHero`, which nothing else reads. Going on counts from the round after the warning. The game kills the hero, even where heroes do not die, and tells it: `told` to that hero, `heard` to the others, each naming {hero}. The notes must give the warning plainly, and leave the death to the game. The Escape has one.
- An NPC's `searches` has a `when`, which gives its turn to looking for whoever hides, and a `never`, while which it does not choose to look. Either may be left out, and neither may wait on the judge. Where the notes say foes look for nobody without a reason, give them a `never` on a flag the judge sets once they have one. Without it they search every round.
- Where the notes have an NPC out to put someone over a boat's side, give them `throwsOverboard: { who, when }`, and the encounter `shoveOver` with the words for going over the rail. The game plans those turns, so the story and the record agree on who is in the water. `when` may not wait on the judge. Leave out what the game sees to itself: one who is charmed by them, Bloodied, or cannot reach them chooses their own turn.
- Where the notes have an NPC cut a boat loose after a turn over the line, give them `castsOff: { at, when, stands, cuts }`, in an encounter with a `drift` rule. `at` is the place the line is tied. `when` is when they make for it, and may not wait on the judge. Leave out a case the record cannot see, and the NPC chooses. `stands` and `cuts` are the lines that tell each turn. The game walks them there, has them cut it on their next turn, and sets the `drift` flag as that round ends. Do not put that flag in `sets`, or the game master could not set it when a hero cuts the line.
- Give an NPC who would never surrender `neverYields: true`, in every encounter they are in. Then no roll, turn or round end marks them yielded, and `out` means dead, gone or down. In the next scene, `alive` means they got away, and so did whatever they carried.

## 5. Check each question against its sentence

Make a table for John: question, the sentence, and what you read into it. Then ask of each:

- Does the question mean what the sentence says, no wider and no narrower?
- Does every clause of every way out appear in a condition? Name any you dropped and why.
- Read the scene's intro as the judge would. Would any answer already look true?
- Walk three rounds through: the way out met plainly, one that comes close, and a clever one nobody wrote.
- Can the scene get stuck, with everyone gone and no condition true?

Do not invent an answer the prose does not give. List what it leaves open and let the author settle it.

## 6. Look for dead ends

Do this once the block holds. What a player can do that nothing follows from is the author's to answer, not yours.

1. Read the scene as a stubborn player would: leave early, refuse to answer, stay behind, hide, charm or spare someone, split the party.
2. Work out the way each of those takes with `wayOf` in `apps/desktop/runtime/judged-scenes.test.ts`. It needs no model.
3. Where none is taken, say whether the scene should simply go on. If not, propose the cheapest outcome that is fair to the player: a scene that exists, then a flag that changes the next opening (a variant's `opening` is read in place of the intro, its `intro` after it), then a new scene.
4. Stop, and show the author one at a time. Write only what they approve.
5. Keep each in `DEAD_ENDS` in that test, with the scene it leads to once it has one.

## 7. Validate

1. `d20_file_validate` on the file, or compile the adventure. Fix every `judge.*` finding.
2. `pnpm --filter @d20/desktop prepare:runtime`, then the tests in `apps/desktop/runtime/judged-scenes.test.ts`.
3. A probe or a playtest spends John's usage. Show the cost and ask first.

A later edit to the prose can leave a question behind. The compiler warns when its `from` is gone. Read the question again before you copy in the new sentence.
