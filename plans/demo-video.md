# Demo gameplay video

Opened 2026-12-28. Status: **John approved the cut on 2026-12-28.** `/demo` needs its deploy, then John uploads. The files are in `~/Desktop/Demo Video`: `final-cut.mp4`, with captions inside, and `final-cut.vtt`. There is no vertical version: John dropped it.

This replaces the [December 22 video](midnight-summons-video.md) on `/demo`, the homepage and The Midnight Summons page. That one shows the old purple die and frames, Thalbern’s bow across his face, and no combat demo.

It runs 2:58 in 16:9. It keeps the same story and the same rolls, and adds 50 seconds of the combat demo.

## What changed in the final cut

- The narrator’s “He offers it his rations.” is out, since the move just typed says it. Thalbern’s line is alone in its shot.
- Two things the film showed up are mended in the game. Every missile made its shaders again as it flew, which could hold the picture for up to a second (`packages/stage/src/missiles.ts`). And a hurt owlbear no longer cries, so its blow is heard alone.

## What changed in the fourth cut

- The arrow lands on the owlbear with a thunk alone, and the narrator waits for it. The game’s own cry for a hurt owlbear, `owlbear-hurt-1`, rattles like a zip and is out.
- The battle says how it plays, spoken and on cards: turns, real 5E rules, real dice, and an AI Game Master who narrates.
- The narrator reads two of the Game Master’s own lines from that game, after the hammer and over the Magic Missiles.
- The battle is 11 seconds longer to hold those lines. The music is played round again and turned down under each voice.
- The rules credit for the SRD 5.2.1 is in the captions file and the video’s comment.

## What changed in the third cut

- Wollandora’s last line now hints at the mission: “Thalbern. Relics were stolen from the elves’ vaults. And I fear my own kin are selling them.” It says what the adventure’s GM Notes say.
- The battle’s card says “Combat Demo”.
- “Sneak Past” is played by clicking a suggestion. A card says “Pick a suggestion, or type anything you like”.
- Effects are held at least 8 dB under the voices, with their boom and edge taken off. The hammer and the arrow had been 5 dB over them.
- Poppen’s hit is out. Seven wide shots show both sides trading blows across the whole span.

## What changed in the second cut

- “Meet me at the Old Standing Stones at midnight.” is gone. The title card has music alone.
- “Easy, friend.” is spoken again. Alone, the narrator’s voice began “Easy” with an “aw”. The new one is cut from a longer sentence, where it says it right.
- The rescue ends with the whole exchange between Wollandora and Thalbern, then a breath of black before the battle’s first drum.
- The battle is filmed with 3D figures. The Iron Forge-Span had no played look in `asset-library/looks.ts`, so all nine who fight there stood as cards, in the video and in the demo itself.

## What we already have

- **The two saved games.** Shots 1 to 26 come from the two games behind the December 22 video. Both still exist, with every line and roll. They replay without the GM, so a shot can be taken as often as it needs.
- **The replay works today.** Tested headless on 2026-12-28 at 1920×1080: the bow, the rations, the rescue and the stones all play on the current stage with their saved rolls.
- **The tools.** They are in `.d20-review/demo-video`, which git ignores. `rec.cjs` records the takes, `fight.cjs` plays the battle, `t-exchange.js`, `t-suggest.js`, `t-battle3d.js` and `t-wide.js` film the newer shots, `quiet.sh` films a take again if it dropped frames, and `shots.py` and `battles.py` are the edit.
- **To record again:** copy the two files in its `replay-page` folder to `app/dev/summons-replay/` without the `.txt`, run `rec.cjs` against the dev server on port 3000, then remove that folder.

Only the battle, shots 27 to 41, needed new play.

## Rules

- A typed move, its roll and its result come from the same saved turn, in that order. The clicked suggestion is the one exception: the GM offered it for this same moment in another run, and the roll and result are the saved game’s own hide.
- The dice are real. No setting picks a roll. The app’s autopilot does by default, so don’t use it here.
- Every typed move and every roll shows the interface. Other shots may hide it.
- Captions match the narrator word for word.

## Shot list

### Opening

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 1 | 0:00.0 | 5.4 | The owlbear comes out of the trees. No interface. | “An owlbear crashes out of the undergrowth, fifteen feet of bear with the head of an owl.” |
| 2 | 0:05.4 | 2.8 | It shrieks at the camera. | Its shriek. Card: “What would you do?” |
| 3 | 0:08.2 | 3.4 | Thalbern on the moonlit trail. No interface. | Music. Card: “The Midnight Summons. A solo 5E adventure with an AI Game Master.” |
| 4 | 0:11.6 | 4.9 | Thalbern creeps along the trail, bow clear of his face. | “Midnight is near. Thalbern moves quietly through the dark undergrowth.” |
| 5 | 0:16.5 | 5.5 | The tree line. | “A sharp crack breaks the hush. Something large has stepped on a branch.” |

### Fight

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 6 | 0:22.0 | 2.0 | Standoff, over Thalbern’s shoulder. | Card: “One Encounter / Unlimited Choices. Fight.” |
| 7 | 0:24.0 | 4.1 | Close on the prompt as the move is typed. | “I shoot the owlbear with my longbow.” Keys, then Send. |
| 8 | 0:28.1 | 4.4 | He draws. | “Thalbern draws his longbow and looses an arrow at the owlbear.” |
| 9 | 0:32.5 | 5.1 | The bronze die, whole frame. 13 + 7 = 20 against AC 13. Hit. | The die. Card at the side: “Real 5E rules. d20 + attack bonus vs. Armor Class.” |
| 10 | 0:37.6 | 5.2 | The arrow lands. | Bowstring, then a thunk. “The arrow sinks deep into the owlbear’s shoulder.” |

### Sneak

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 11 | 0:42.8 | 1.6 | The ferns. | Card: “Another Way. Sneak Past.” |
| 12 | 0:44.4 | 4.8 | Close on the prompt. The pointer clicks “Hide in the ferns”, the reply fills in, then Send. | Card: “Pick a suggestion, or type anything you like.” |
| 13 | 0:49.2 | 5.3 | He crouches into the ferns. | “Thalbern slips into the thick ferns beside the trail and goes still among the fronds.” |
| 14 | 0:54.6 | 3.9 | The die lands on 2. 2 + 7 = 9 against DC 15. | The die, then nothing. |

### Offer food

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 15 | 0:58.5 | 2.0 | The owlbear, close. It found him. | Card: “Or Try This. Offer Food.” |
| 16 | 1:00.5 | 5.0 | Close on the prompt. | “I lower my bow and offer it my rations. ‘Easy, friend.’” |
| 17 | 1:05.5 | 2.5 | Thalbern’s face. | Thalbern: “Easy, friend.” |
| 18 | 1:08.0 | 3.9 | The die lands on 10. He needed a 19. | The die. Hold on the number. |
| 19 | 1:11.9 | 6.5 | The shriek, straight at the camera. | “The owlbear only shrieks louder at the offered food, feathers bristling along its neck.” |
| 20 | 1:18.4 | 5.1 | The claws. He falls. | “The owlbear lunges, both claws raking across Thalbern.” |

### Rescue

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 21 | 1:23.5 | 7.0 | Wollandora steps out, staff glowing. | “Wollandora steps from the shadows, her staff glowing.” Wollandora: “That’s enough, beast of the wood!” |
| 22 | 1:30.5 | 5.3 | The green wave. The owlbear runs. | “A wave of natural power stuns the owlbear and drives it back into the forest.” |
| 23 | 1:35.8 | 5.9 | Half circle round them, low. The picture is grey until she heals him, then the colour comes back. | “Wollandora kneels in the moss and binds Thalbern’s wound with quick craft.” |
| 24 | 1:41.7 | 3.9 | Pushes in on her, over his face. | Wollandora: “You look like you’ve seen better nights, ranger.” |
| 25 | 1:45.6 | 4.2 | Pushes in on him, looking up at her. | Wollandora: “Come, the stones are not far, and our business is urgent.” |
| 26 | 1:49.8 | 12.5 | Rises behind him to show the ring under the moon, then pushes in on her. Fades to black for 0.8 seconds. | “Moonlight silvers the ancient Standing Stones.” Wollandora: “Thalbern. Relics were stolen from the elves’ vaults. And I fear my own kin are selling them.” |

“Come, the stones are not far” is the Game Master’s own line from another played game of this encounter. Her last line is written for the film from the adventure’s GM Notes. The rest is the adventure’s text.

### The battle (new)

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 27 | 2:02.3 | 4.4 | The Iron Forge-Span fades up from its fire, and the camera comes down behind the party. | The first drum. Card: “Combat Demo. Trial of the Iron Forge-Span. Turn-based combat with real 5E rules.” “Combat is turn-based, and plays by real 5E rules.” |
| 28 | 2:06.7 | 4.6 | The two dead on the bridge, then the cultist, close. | “[Cultist] The bridge is ours. Cast them into the forge.” |
| 29 | 2:11.3 | 4.9 | The whole prompt with the party over it, then close, “What does Branka do?” | Typed: “I charge the nearest undead and bring my warhammer down on it.” Spoken: “You command the whole party, one turn at a time.” |
| 30 | 2:16.2 | 5.1 | The die, whole frame. 18 + 5 = 23 against AC 14. Hit. | The die. “Every dice roll is real.” Card at the side, once it lands: “Real dice rolls. 18 + 5 = 23 beats Armor Class 14.” |
| 31 | 2:21.3 | 2.9 | Wide from behind the party. Branka runs the length of the ring at the dead. | Card: “An AI Game Master narrates what happens.” “And an AI Game Master narrates what happens.” |
| 32 | 2:24.2 | 4.6 | Close from the side. The hammer lands and the first of the dead falls. | The blow, on an accent of the music, as is every hit after it. “The warhammer caves in the armored dead thing’s chest. It folds onto the bronze ring and lies still.” |
| 33 | 2:28.8 | 3.2 | High and wide. The assassin crosses the ring at Lyra. |  |
| 34 | 2:32.0 | 2.8 | Close from the side. He cuts at her and she ducks under it. | The blade. |
| 35 | 2:34.7 | 2.9 | Wide from behind the foes. The dead archer’s arrow skips off Branka’s shield. | The arrow. |
| 36 | 2:37.7 | 1.8 | Wide from the west. The Zealot cuts Branka. | The blade. |
| 37 | 2:39.5 | 0.9 | Close. Thalbern draws. |  |
| 38 | 2:40.4 | 2.9 | Wide from behind the party. His arrow fells the archer. | The arrow. |
| 39 | 2:43.3 | 1.2 | Close. Lyra points a hand. | “Darts of glowing force streak across the ring and burst against the Covenant Zealot’s chest.” |
| 40 | 2:44.5 | 3.5 | Wide from behind the foes. Her Magic Missiles cross the whole ring at the Zealot. | The missiles. |
| 41 | 2:48.0 | 4.8 | High and wide, holding on the whole fight as the cultist’s spectral blade glances off Branka. | |

### End card

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 42 | 2:52.8 | 5.4 | Moonlit forest, going dark. The gold D20 mark. | “Play Free in Your Browser. **D20Adventures.com/demo**. Free and open source.” |

## The battle’s source

- Claude played it headless in the browser demo on the dev site. The first try met the bar, so there was no second.
- In two rounds Branka, Thalbern and Poppen each felled a foe, and Lyra’s Magic Missile hit.
- Lyra’s Acid Arrow missed, with Disadvantage. So shots 29 to 31 went to Branka, who had the best hit.
- Every shot replays that game’s saved beats, with the camera held where the film needs it. The typed move, the roll and the result are the ones it saved.
- The game’s own dip to black, as a figure falls, is left out of those replays.

## Order of work

1. Done: the story, the battle, the cards, the cut, the mix at −14 LUFS and the captions.
2. Done: John approved it.
3. **Next:** the deploy, then the upload.

## Publishing

1. Deploy `/demo` first, since the end card names it. The deploy also brings the 3D figures to the battle.
2. John uploads, with captions, the music credits and the SRD 5.2.1 credit. All of it is at the end of `final-cut.vtt`. The SRD licence lets us use its rules with that credit and say “5E compatible”. The video says “real 5E rules”, as the homepage does. Leave out the name Dungeons & Dragons and its logos. YouTube gives it a new address.
3. Put the new id in `lib/gameplay-video.ts`, and write a new gameplay post, which supplies the homepage video.
4. Retake the three `/demo` stills from the same recordings, so the pictures match the video and show 3D figures.
5. Run `pnpm content:video add`, then archive the footage.
