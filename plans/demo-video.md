# Demo gameplay video

Opened 2026-12-28. Status: John watched the first cut and asked for changes. The second cut is made. **Waiting for John to watch it.** The files are in `~/Desktop/Demo Video`: `second-cut.mp4` with captions, and `second-cut-vertical.mp4`.

This replaces the [December 22 video](midnight-summons-video.md) on `/demo`, the homepage and The Midnight Summons page. That one shows the old purple die and frames, Thalbern’s bow across his face, and no combat demo.

It runs 2:35 in 16:9. It keeps the same story and the same rolls, and adds 28 seconds of the combat demo.

## What changed in the second cut

- “Meet me at the Old Standing Stones at midnight.” is gone. The title card has music alone.
- “Easy, friend.” is spoken again. Alone, the narrator’s voice began “Easy” with an “aw”. The new one is cut from a longer sentence, where it says it right.
- The rescue ends with the whole exchange between Wollandora and Thalbern, with the camera moving in every shot. Her music ends, a breath of black, then the battle’s first drum.
- The battle is filmed again with 3D figures. The Iron Forge-Span had no played look in `asset-library/looks.ts`, so all nine who fight there stood as cards, in the video and in the demo itself.

## What we already have

- **The two saved games.** Shots 1 to 26 come from the two games behind the December 22 video. Both still exist, with every line and roll. They replay without the GM, so a shot can be taken as often as it needs.
- **The replay works today.** Tested headless on 2026-12-28 at 1920×1080: the bow, the rations, the rescue and the stones all play on the current stage with their saved rolls.
- **The tools.** They are in `.d20-review/demo-video`, which git ignores. `rec.cjs` records the takes, `fight.cjs` plays the battle, `t-exchange.js` and `t-battle3d.js` film the new shots, `shots.py` and `battles.py` are the edit, and `vertical.py` is the 30-second cut.
- **To record again:** copy the two files in its `replay-page` folder to `app/dev/summons-replay/` without the `.txt`, run `rec.cjs` against the dev server on port 3000, then remove that folder.

Only the battle, shots 27 to 32, needed new play.

## Rules

- A typed move, its roll and its result come from the same saved turn, in that order.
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
| 6 | 0:22.0 | 2.0 | Standoff, over Thalbern’s shoulder. | Card: “One Encounter / Three Choices. Fight.” |
| 7 | 0:24.0 | 4.1 | Close on the prompt as the move is typed. | “I shoot the owlbear with my longbow.” Keys, then Send. |
| 8 | 0:28.1 | 4.4 | He draws. | “Thalbern draws his longbow and looses an arrow at the owlbear.” |
| 9 | 0:32.5 | 5.1 | The bronze die, whole frame. 13 + 7 = 20 against AC 13. Hit. | The die. Card at the side: “Real 5E rules. d20 + attack bonus vs. Armor Class.” |
| 10 | 0:37.6 | 4.9 | The arrow lands. | Bowstring, then its cry. “The arrow sinks deep into the owlbear’s shoulder.” |

### Sneak

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 11 | 0:42.5 | 1.5 | The ferns. | Card: “Another Way. Sneak Past.” |
| 12 | 0:44.0 | 3.9 | Close on the prompt. | “I slip into the ferns and hide.” |
| 13 | 0:47.9 | 5.3 | He crouches into the ferns. | “Thalbern slips into the thick ferns beside the trail and goes still among the fronds.” |
| 14 | 0:53.2 | 3.9 | The die lands on 2. 2 + 7 = 9 against DC 15. | The die, then nothing. |

### Offer food

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 15 | 0:57.1 | 2.0 | The owlbear, close. It found him. | Card: “Or Try This. Offer Food.” |
| 16 | 0:59.1 | 5.0 | Close on the prompt. | “I lower my bow and offer it my rations. ‘Easy, friend.’” |
| 17 | 1:04.1 | 4.4 | Thalbern’s face. | “He offers it his rations.” Thalbern: “Easy, friend.” |
| 18 | 1:08.5 | 3.9 | The die lands on 10. He needed a 19. | The die. Hold on the number. |
| 19 | 1:12.4 | 6.5 | The shriek, straight at the camera. | “The owlbear only shrieks louder at the offered food, feathers bristling along its neck.” |
| 20 | 1:18.9 | 5.1 | The claws. He falls. | “The owlbear lunges, both claws raking across Thalbern.” |

### Rescue

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 21 | 1:24.0 | 7.0 | Wollandora steps out, staff glowing. | “Wollandora steps from the shadows, her staff glowing.” Wollandora: “That’s enough, beast of the wood!” |
| 22 | 1:31.0 | 5.3 | The green wave. The owlbear runs. | “A wave of natural power stuns the owlbear and drives it back into the forest.” |
| 23 | 1:36.3 | 5.9 | Half circle round them, low. The picture is grey until she heals him, then the colour comes back. | “Wollandora kneels in the moss and binds Thalbern’s wound with quick craft.” |
| 24 | 1:42.2 | 3.9 | Pushes in on her, over his face. | Wollandora: “You look like you’ve seen better nights, ranger.” |
| 25 | 1:46.1 | 4.2 | Pushes in on him, looking up at her. | Wollandora: “Come, the stones are not far, and our business is urgent.” |
| 26 | 1:50.3 | 10.5 | Rises behind him to show the ring under the moon, then circles her. Fades to black for 0.8 seconds. | “Moonlight silvers the ancient Standing Stones.” Wollandora: “Thalbern. The forest is grateful you are here.” |

“Come, the stones are not far” is the Game Master’s own line from another played game of this encounter. The rest is the adventure’s text.

### The battle (new)

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 27 | 2:01.6 | 3.2 | The Iron Forge-Span fades up from its fire, and the camera comes down behind the party. | The first drum. Card: “The Other Demo. Trial of the Iron Forge-Span. Command the whole party.” |
| 28 | 2:04.8 | 4.6 | The two dead on the bridge, then the cultist, close. | “[Cultist] The bridge is ours. Cast them into the forge.” |
| 29 | 2:09.4 | 4.9 | The whole prompt with the party over it, then close, “What does Branka do?” | “I charge the nearest undead and bring my warhammer down on it.” |
| 30 | 2:14.3 | 4.1 | The die, whole frame. 18 + 5 = 23 against AC 14. Hit. | The die. |
| 31 | 2:18.4 | 3.4 | She runs at the camera, then the hammer lands and the first of the dead falls. | The blow, on an accent of the music. |
| 32 | 2:21.9 | 8.1 | Three hits, in the order they were played: Thalbern’s arrow fells the archer, Lyra’s Magic Missile, Poppen’s dagger fells the assassin. | One hit on each accent of the music. |

### End card

| # | Start | Length | Picture | Words and sound |
| --- | --- | --- | --- | --- |
| 33 | 2:30.0 | 5.4 | Moonlit forest, going dark. The gold D20 mark. | “Play Free in Your Browser. **D20Adventures.com/demo**. Free and open source.” |

## The battle’s source

- Claude played it headless in the browser demo on the dev site. The first try met the bar, so there was no second.
- In two rounds Branka, Thalbern and Poppen each felled a foe, and Lyra’s Magic Missile hit.
- Lyra’s Acid Arrow missed, with Disadvantage. So shots 29 to 31 went to Branka, who had the best hit.
- Every shot replays that game’s saved beats, with the camera held where the film needs it. The typed move, the roll and the result are the ones it saved.
- The game’s own dip to black, as a figure falls, is left out of those replays.

## Order of work

1. Done: the story, the battle, the cards, the cut, the mix at −14 LUFS and the captions.
2. Done: a 30-second vertical of shots 2 and 15 to 20, filmed again on a phone-shaped page, then the end card.
3. **Next:** John watches the second cut once muted on a phone and once with headphones.

## Publishing

1. Deploy `/demo` first, since the end card names it. The deploy also brings the 3D figures to the battle.
2. John uploads, with captions and the music credits. YouTube gives it a new address.
3. Put the new id in `lib/gameplay-video.ts`, and write a new gameplay post, which supplies the homepage video.
4. Retake the three `/demo` stills from the same recordings, so the pictures match the video and show 3D figures.
5. Run `pnpm content:video add`, then archive the footage.
