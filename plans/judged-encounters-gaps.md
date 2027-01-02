# Covert Cargo: What Has No Outcome Yet

What a player could do in Covert Cargo that nothing follows from. Written 2026-12-31 for the trial in `plans/judged-encounters.md`. A report only: no scene, question or condition was changed for it. John chose to add outcomes after the trial's verdict, as its own phase.

**How it was found, with no model calls:**

- Every combination of answers and recorded facts in the eight judged scenes was listed, and those with no way out were read by hand. Most cannot happen, or mean the scene should go on.
- An agent read all eleven scenes as a stubborn player would.
- Those marked **proven** were put to the game's own rules, nine situations in all, with made-up positions and answers. Each gave no way out. The rest come from reading only.
- Saved games say little. The five kept in `.logs/sweeps` all took the same path, from The Shipment through The Disturbance and The Transaction to the fight. None saw The Fake or The Crate, and none used an improvised ending.

Where nothing follows, the scene plays on. A fight or an improvised ending can still end it.

## Slips in the Draft

**Both fixed December 31,** before the playthroughs, with tests in `apps/desktop/runtime/judged-scenes.test.ts`. The prose answers these two, and the first conditions missed it. Neither fix touches a question, so neither changes the judge test.

1. **A man driven off the boat (Battle on the Boat, proven).** Silas is down, Reinhard is in the river, and the tug drifts off with the heroes aboard. The notes say “down, bound or driven off the boat”. The condition only knows down, dead, fled or yielded.
   - Fix: once the tug is adrift with a hero aboard, a man who is not aboard counts as beaten.
   - A man tied up still counts only when the game master marks him as yielding.
2. **Silas refuses, and no hero is aboard (The Fake, proven).** Lyra stands on the pier. The fight needs her aboard, and the escape needs her in the trees or Silas charmed. The notes say the tug casts off once no hero contests it.
   - Fix: a refusal with no hero aboard leads to The Escape, charmed or not.

## Dead Ends

3. **Lyra gets away while another hero is aboard (The Disturbance, The Fake, The Transaction, proven in each).** The escape waits until no hero is aboard. Poppen creeping aboard as Lyra runs is a likely play.
   - Outcome: Battle on the Boat, once the men find him. It needs an opening of its own, since today's speaks to Lyra in the cabin. A flag, no new scene.
   - If they never find him, see 5.
   - **Built December 31, for The Shipment too.** John chose that the men sail with him aboard. A new opening is read in place of the one that speaks to Lyra (a variant's `opening`), with the flag `cargo.lyraAway`. Found aboard, he is shoved for the river. Hidden, he is not known of, and the choice is his. Off the tug leads to The Escape. The Disturbance now pays the elves in a hurry when she runs, as The Shipment does, and in The Fake they leave unpaid. No model has been asked yet.
4. **Aelar has gone, and Lyra is on the pier (The Transaction, proven).** The men can turn on her only aboard.
   - Outcome: Battle on the Boat with an opening of its own, on the pier.
   - **Built December 31.** John chose that they go after her there, and give her up for the boat once another hero attacks, since getting away with it is the mission. The game notes as each round ends whether she is aboard (`cargo.lyraAshore`), so a fight that opens from The Disturbance or The Fake with her ashore reads the same opening. In The Fake a deal called off now brings them after her on the pier too, where the tug used to leave. Hidden ashore, she is not found by this, and the scene goes on. No model has been asked yet.
5. **A hero hides aboard and rides the tug to Kordavos (Battle on the Boat, proven).** With Lyra in the river and Poppen hidden, the fight never ends. Overboard's notes put him back on the bank, which undoes the player's choice.
   - Outcome: a `cargo.stowaway` flag, and a short scene where he slips off at the quay and meets the others. **This is the one new scene worth writing.**
   - **Built December 31, with no new scene.** John chose that Silas searches the boat once after the mist closes, his Perception against the hero's Stealth. Found, the fight goes on. Not found, the others go on to Overboard or The Escape, and the stowaway plays the ride in the same rounds (`cargo.stowaway`). What they do is told to them alone, and they are not asked which road the others take.
   - Aboard they can listen, find the slip under the crate's seal (`cargo.tally`), or go over the side and swim back. They slip off at the quay as the others reach Kordavos, seen or unseen by whether they were still hidden.
   - **If every hero able to act hides aboard,** nobody is left ashore to follow. The story stays on the tug for two quiet rounds and opens Down the Mordava at the quay (`cargo.allAboard`).
   - Reinhard searches if Silas is out of the fight. With a man still fighting on the bank, nobody searches yet. No model has been asked yet.
6. **Silas is charmed, and Lyra stays aboard (The Fake, proven).** He spares her, she does not leave, and nothing moves.
   - Outcome: Reinhard casts off after one more round. Anyone still aboard then is in Battle on the Boat, where a charmed Silas already will not harm her.
   - **Built January 1.** John chose that Silas tells her to go ashore, and that Reinhard goes for her alone if she is still aboard a round later. The judge is asked whether he has told her (`lyraWarned`), only while he is charmed, so the round she gets starts once she has heard it. If she goes with another hero still aboard, the fight opens on that hero.
   - The fight has two openings for a charmed Silas, one with her aboard and one with her ashore. The game keeps whether he is charmed as each round ends (`cargo.silasCharmed`), so they serve a fight out of The Disturbance and The Transaction too, and his side of it changes if the charm ends. In those two scenes she gets no warning first.
   - A creature made Friendly by *Charm Person* or *Charm Monster* now makes way for its charmer in every fight (`makesWay` in `packages/gm-core/src/sheet/sides.ts`). Silas stands in the cabin door as the fight opens, and had barred it to her all the same.
   - Left as it is: with both men charmed, the scene waits for her to go. No model has been asked yet.
7. **Lyra never gives a verdict (The Shipment, The Disturbance).** Silas may pay all the same, which only The Disturbance asks about. If he calls the deal off, neither scene goes anywhere.
   - Outcome: one question in both scenes with two answers, he pays all the same or he calls it off. It takes the place of `paysAnyway`. A deal called off goes the way of a refusal in The Fake: the elves leave unpaid, and the men turn on the witness.
   - **Built December 31, more simply.** John chose that Silas always gambles and pays once his last count runs out, in both scenes, so `paysAnyway` stays and The Shipment asks it too. Its words now cover silence as well as a refusal. None of the labelled rounds has a yes for it, so no model has been tested on one.
8. **Lyra runs before her verdict (The Shipment, proven).** The notes expect it, since the men strike if she bolts. If she gets clean away, nothing follows.
   - Outcome: The Escape, with the `lyraFled` question three other scenes use.
   - **Built December 31.** John chose that Silas pays in a hurry and sails, since a witness is loose. With the case stolen the elves leave unpaid. No model has been asked yet.

18. **The tug goes while Reinhard is ashore (Battle on the Boat).** He goes after Lyra on the pier since gap 4, and a hero may hold him there. The notes never said whether Silas waits.
    - **Built December 31.** John chose that Silas leaves him, and the heroes finish the fight with him on the pier. He fights only to get clear: he leaps for the tug while it is close, or runs for the trees, and if cornered fights to the death (gap 10). No way out to Overboard or The Escape opens while he fights on there, or while he is held or was attacked there with the tug still moored (`pinned`, `attacked`).
    - With the tug gone and Lyra not on it, The Escape now opens on the record, and the judge is not asked. Overboard no longer tells her plunge again if she has been out of the river for a round (`cargo.lyraOut`). No model has been asked yet.

## Choices With Nothing Behind Them

9. **Sail the captured tug to Kordavos (The Crate).** The notes expect it, and say to warn them that it hands the stone back. If they go anyway, none of the three answers describes it, and the judge may pick a wrong one.
   - Outcome: a fourth answer, leading to Down the Mordava with an opening of its own and the stone marked as arrived. Kordavos already plays that.
   - **The game gives the warning since Luna's first game of it.** Luna gave it a round late, and told the tug leaving while it was still tied up. So where the party settles on sailing and nobody has told them yet, the game tells them in its own words (`tells` in `sets`).
   - **Built January 1.** John chose that they get one plain warning and can still sail. The answer is `sail`. The judge is asked whether they have heard that Blackthorn's men wait for the boat (`dockWarned`), and whoever had chosen to sail before that chooses again (`reopens`), so a hero who thinks better of it is not held to it.
   - They go over the rail as the tug comes in (`cargo.sailedIn`), and the stone is Blackthorn's again, unless they sank it or gave it to Wollandora first. An unpaid scrollcase taken off Silas's body stays with the heroes (`cargo.caseStolen`).
   - **The stowaways' opening had a slip.** They swam to the Eastern Quay, and Welcome to Kordavos opens as the barge that brought them leaves. Both now go over the rail into a passing barge. The journal and the epilogues no longer put those who came in on the tug on the bank.
   - Left for Welcome to Kordavos: with Silas and Reinhard both dead and the stone in Kordavos, Alaric guards Warehouse 14 alone, and he surrenders once alone. Only sailing in can lead there. No model has been asked yet.
   - **Changed January 1.** The river watch lets them in at the water gate, and the dock guards arrest them. The warning says so.
   - **Replaced January 1.** No hero can steer the tug, so it runs aground beside the pier wherever they mean to take it: `plans/covert-cargo-ending.md`.
10. **A living prisoner (The Crate).** A cornered man can yield, but the notes cover only bodies. Kordavos drops both men when the crate is lost.
    - Outcome: a flag for held, freed or handed over, and one line in Kordavos. A freed Silas would report who was there.
    - **Built January 1, by closing it.** John: neither Silas nor Reinhard ever surrenders. Betraying the Blackthorns means death, so they fight to the death or flee. There is never a prisoner. An NPC marked `neverYields` is never marked yielded, by a roll, by his own turn or by the end of a round. The DC 15 check can only make him run sooner.
    - **A slip it turned up.** The Crate put the unpaid scrollcase in a hero's pack even when Silas had got away with it. Now only his body gives it up. The notes there say which of the two got away.
    - Left for Welcome to Kordavos: its Mystery Cargo still has the two lower their weapons where no witness from the pier is present.
11. **The party cannot agree (Overboard, The Crate, The Escape).** The question waits until every hero settles on one place. Three strangers may well not. **Seen in play on December 31:** one who never says held The Crate for 13 rounds.
    - **Partly closed:** a player who has not said can now click the way the others chose. Heroes who truly disagree still wait.
    - Outcome: most heroes decide. One who parts ways gets a closing line. John's call, since it is a rule and not a gap in the prose.
    - **Built January 1.** John: most heroes decide, and nobody is dragged along. Once half the heroes or more choose one way, and more than choose any other, the game says the party is ready. The others have a round to come along or say where they go instead.
    - A hero who chose otherwise parts from the others and reads the closing line of their own way. They may still be picked for Welcome to Kordavos. One who never says goes with the rest.
    - On a tie the game says the party is split, and nobody sets out. The rule is `mostDecide` in the judge block. No model has played it yet.
12. **Cut the mooring line before the fight (The Fake).** The scene suggests it to players. The tug can drift only in Battle on the Boat.
    - Outcome: go there with the line already cut. It needs a question, since the game keeps no record of it.
    - **Built January 1.** John: a hero ashore has no reason to do it. The men would carry on, get rid of Lyra, and put the elves ashore farther down, which is bad for the heroes. So The Fake no longer suggests it, and the game master says what it means before a hero does it.
    - If it is cut all the same, in any of the four scenes before the fight, the game master records it (`cargo.lineCut`), as it does in the fight, so no question is asked. One round is left to step across. Then the fight opens with the tug adrift, or The Escape if no hero is aboard. Lyra left ashore is not chased. The elves wait in the aft cabin and take no part. No model has played it yet.
13. **Follow the elves (The Transaction, The Escape).** Thalbern came to track stolen relics, and they always vanish.
    - Outcome: a flag and a journal line for what a good track shows. No scene.
    - **Built January 1.** John: a good track shows where they went and ends. One who keeps on is warned off by the elves if they notice him, and shot dead by others of theirs if he goes on all the same. In The Crate, Overboard and The Escape a Survival check, DC 14, shows the tracks going north to a stream (`cargo.elvesTracked`, in the journal). In The Transaction the trouble at the boat comes first, and the tracks keep.
    - Past the stream there is one warning. A hero they notice hears it, and one they do not notice sees the bowmen first, so nobody is shot unwarned. The judge is asked of each hero whether they have been warned (`elvesWarned`), and from the round after that whether they went on (`elvesFollowed`).
    - **The one way for a hero to die in Covert Cargo,** which has `playerDeath: false`. The game does it and tells it (`deaths` in the judge block), on every difficulty. The others hear a cry and have a round before they set out. With every hero dead the story ends. An AI companion is not asked while a player's hero can answer, so none dies of it.
    - Left open: the party screen of Welcome to Kordavos still offers a hero who died here. No model has played it yet.
14. **Go back to Wollandora with the stone lost (Overboard, The Escape).** This leads to The End, which reads as giving up. Thalbern may have pledged to report to her.
    - Outcome: an opening in The End for one who pledged.
    - **Closed January 1, in the prose.** John: her errand includes the city, and she is not to be told every little thing. Her kin may be watching her, and she does not want them to know that she suspects them, so there is no way to reach her. She now says so in The Midnight Summons. In Overboard, The Escape and The Crate the game master reminds Thalbern before he sets out to find her. Wishing to reach her is no choice of a way (`wayOn`). Going all the same, once told, is `away`.
    - **The stone cannot go back to her either,** so The Crate loses the answer `wollandora`, and Covert Cargo the value `returned-wollandora`. Welcome to Kordavos still knows it, for games finished before. The party can hide the stone here or upriver.
    - Her own ending is owed in a later adventure, where the Circle is confronted (The Vaults of Faelendar in `plans/saga-of-the-oath.md`).
15. **Lyra spots a watcher herself (The Shipment).** “Anyone aboard” makes it a disturbance by the letter.
    - Outcome: none until she gives him away. The question already reads that way. Say so in the prose.
    - **Closed January 1, in the prose.** John: Lyra is a player's hero, so the rule is not about her. It now says any NPC aboard. What she spots is hers to use, and if she tells Silas, he has noticed.
16. **Sink the tug during the fight (Battle on the Boat).** Rare. Overboard and The Escape would still say the stone reached Kordavos.
    - Outcome: leave it to improvised play for now.
    - **Closed January 1, in the prose.** John: it takes too long for a fight. By the SRD a keelboat has 100 Hit Points and a Damage Threshold of 10. The game master says so before a hero spends an action on the hull or the stone. The Crate already lets the party sink either one. No model has played it yet.

17. **The telling and the record disagree (Battle on the Boat, seen in a saved game).** Reinhard shoves Lyra from across the cabin. The game moves her five feet and she is still inside. The game master tells her out of the window and into the river. The notes say a failed save always puts her out.
    - The old way goes by the telling. The new way goes by the record, so the fight goes on with her aboard. One of the six saved games with a shove did this.
    - **Seen in play on December 31, in two of Haiku's first three games:** Poppen's feet ran out on the bank and the story put him on the deck. The game left for Overboard as if nobody were aboard, which was so. The story now says where his feet ran out.
    - **That fix holds on Haiku and not on GPT-6 Luna.** Luna read the walk as ending at the gangway, or read no walk, so nothing fell short. It happened in all three of its games. The writer of his words now names the place too. In Luna's next three games that put one right, the reader got one right by itself, and one failed as before (“The Verdict” in `plans/judged-encounters.md`). **Fixed after that:** in a judged fight the game itself says a hero bound for the boat is still ashore, whatever either model read.
    - **Someone the story sends away and the record keeps (The Transaction, seen in all three of Luna's games).** Aelar walks into the woods, and the record has him on the boat for one to three rounds more. The men waited for him to be gone. **Fixed:** the judge is asked, only while the record still has him there.
    - Outcome: make the shove do what the notes say, and have the telling and the record agree on where it leaves her. A fix to the game, not a question.
    - **Built January 1.** John: he means to shove her overboard. If he is not placed for that, he grabs her and moves her, or kills her if that is faster. The game now plans his turns against her (`throwsOverboard`, `packages/gm-core/src/sheet/throw-overboard.ts`), and the model is asked only to tell them, once in place of three times.
    - **Two causes, both fixed.** He shoved from the window's side of her, which pushes her inboard, so he now steps round her first. And nothing put anyone over the rail out on deck, so a shove there now does (`shoveOver`). Heroes can shove the men over it too.
    - From where the fight opens he can shove her out at once in 97 of 106 places she could stand aboard. In the rest he mostly strikes: with 6 hit points she is down and over the side in about 3.1 turns, against 3.6 by grabbing her.
    - He chooses for himself when he is Bloodied, charmed by her, cannot see her or reach her, or Silas is out of the fight.
    - **Ashore too, since January 1.** In Luna's first game of it Lyra fell on the gangway, and he left her there and clubbed Poppen, whom he could not know of. He now shoves or heaves her off a pier or a bank where 5 feet takes her into the water, and his notes say whom he knows of.

19. **Hide the tug short of the harbor (The Crate).** Found in building gap 9. Warned about the quay, a party may well sail part of the way, tie up in the reeds and go in by barge. The nearest answer is `river`, which says the boat is still tied to the hidden pier.
    - Outcome: one more answer to the question about the stone, a new value for `crate.custody`, and a line in Down the Mordava.
    - **Closed January 1, in the prose.** John: a hidden stone near the town is a large loose end, and the pier is the last hiding spot on a busy river. The notes say so, and the game master tells a hero before they cast off. They can still hide the tug here or upriver. No new answer or flag.
    - **Replaced January 1.** No hero can steer the tug, so it runs aground beside the pier wherever they mean to take it: `plans/covert-cargo-ending.md`.
    - **Changed January 1.** No hiding place lasts, here or anywhere. A crate dragged ashore has an answer of its own, `ashore`, and custody `hidden-ashore`.

20. **Leave upriver aboard the tug (The Crate, seen in a finished game on January 1).** The heroes poled the tug upriver, and The End still told it tied to the hidden pier. Going upriver was part of `away`, so nothing set the stone's custody unless the judge also answered `stone`.
    - **Built January 1.** `wayOn` has an answer of its own, `upriver`. It leads to The End and sets `crate.custody` to `taken-upriver`, unless the stone is sunk. No model has played it yet.
    - **Changed January 1.** Hiding the tug no longer gives up Kordavos. `upriver` leads to Return to the City, and only `away` leads to The End.
    - **Replaced January 1.** No hero can steer the tug, so it runs aground beside the pier wherever they mean to take it: `plans/covert-cargo-ending.md`.
21. **The cut tug came back by itself (Battle on the Boat, seen in a finished game on January 1).** Silas cut the line, both men were beaten, and the next scene opened with the tug poled back, though no hero had done it.
   - Fix: the fight stays open while the tug is loose, until a hero brings it in (`tugHeld`). The game warns them twice, a round apart. Then it runs aground beside the pier (`cargo.aground`), and the story goes on to The Crate.
   - A line cut by an NPC counts from that moment, and not from the round after, so a fight won in the round of the cut waits too.

## Closed on Purpose

Players will try these, and the notes already say no. Leave them.

- Buying off or joining Silas and Reinhard while both stand.
- Opening the crate before the verdict.
- Catching the tug once it has gone.
- Carrying off the 500-pound stone by hand.
- Bringing the elves into a fight that is not theirs.

## The Order

| When | Gaps | What it takes |
| :-- | :-- | :-- |
| Done | 1, 2 | Two conditions |
| Done | 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 18, 19 | Two questions reused, six new, one new answer, one answer dropped, nine openings, no new scene |
| Done | 11 | One rule from John |
| Done | 15, 16 | Wording |
| Done | 17 | The game plans Reinhard's turns against Lyra |
| Done | The new outcomes, prepared | 57 rounds labeled by hand and nine short games, listed in step 7 of `plans/judged-encounters.md` |
| Next | The new outcomes, played | Ask the judge, then play the games with a model, once John agrees to the cost |

No scene goes over six questions. Four come closest, with five: The Shipment, The Crate, Overboard and The Escape.

## How the Phase Runs, After the Verdict

John opened the phase on December 31. He is shown one gap at a time, 8 first.

1. **Done:** the known dead ends are a free check, `DEAD_ENDS` in `apps/desktop/runtime/judged-scenes.test.ts`. Gap 7 is not in it, since no question asks it yet.
2. **Done:** step 6 of `.agents/skills/structure-encounter/SKILL.md` looks for dead ends and stops for the author.
3. For each gap John approves, take the cheapest outcome that is fair to the player: an existing scene, then a flag that changes the next opening, then a new scene.
4. Label rounds for each new question before a model answers it, and hold them to the same bar.

Nothing is made up during play. Improvised endings stay, for what no list foresees.
