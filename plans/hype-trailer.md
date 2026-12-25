# D20 Adventures hype trailer

Opened 2026-12-24. Status: John said go on 2026-12-25. The pier, gates and festival takes are recorded with `record:replay`. The drake fight is recorded with `pnpm drop drake --record --live`. A rough cut of 60 seconds is ready for John to judge the pacing. Its festival has crowd shots only, and its clean shots are cropped to hide the interface, so they are soft until those takes are recorded again with the interface hidden. The last video, [The Midnight Summons](midnight-summons-video.md), showed one adventure in two minutes. This one sells the whole game in 60 seconds.

## The idea

**Three strangers, one road to Kordavos, one die still in the air.**

The owlbear opens with the whole game in 13 seconds: you type a move, the die lands, the world answers. Then the trailer follows one party, Poppen, Thalbern and Lyra, from a hidden riverboat to the gates of Kordavos, through the Harvest Festival and into a fight. The last roll never finishes.

Every move, roll and result comes from a saved game. The fight starts at its own encounter instead of being played up to, and everything after that is live play.

## What “matches the actual gameplay” means

- A typed move, its roll and its result come from the same saved turn, in that order.
- Cuts may remove waiting. They never change an outcome or join a roll to another turn’s result.
- Pictures come from the game running live, on the sets and figures players get that day. No generated video. No Asset Library looks that are not in play.
- Shots without the interface use the game’s own Hide UI key (H). Every typed move and every roll shows the interface.
- Narration is the game’s narrator reading the saved text. Captions match it word for word.
- Music and effects come from the game. The edit may move them.
- The end card promises only what a visitor can do. The Midnight Summons is free in the browser. The other adventures are hosted from the desktop app.

## The cut, 60 seconds, 16:9

| Time | Picture | Words and sound | Source |
| --- | --- | --- | --- |
| 0–3s | The owlbear fills the frame and shrieks. | Its shriek, then silence. | `roar.mkv` |
| 3–13s | Thalbern offers his rations. The die stops on 10. He needed a 19. Claws. | Card: “What would you do?” Then “Easy, friend.” | `offer.mkv`, `friend.mkv` |
| 13–16s | Black, then the D20 Adventures mark. | River water under the mark. | New |
| 16–21s | **Covert Cargo.** The pier before dawn, the lamplit boat, Poppen in the brush, Thalbern in the thicket. | “A river boat bound for Kordavos lies moored at a hidden pier on the Mordava.” | Cargo save, turn 0 |
| 21–28s | Lyra raises her staff to the shut crate and casts Detect Magic. The violet wave passes over it. Silas watches her. | “Give me a moment.” “To Lyra alone, an ancient, potent enchantment glows within the shut crate.” Silas: “Is it genuine?” No answer. | Cargo save, turn 0 |
| 28–35s | **The Gates of Kordavos**, as the game opens it. The arch and banners, the long line, the three of them near the back. | The Kordavos theme arrives on the cut. “Festival law! No one passes this gate alone.” | Kordavos save, turn 0 |
| 35–42s | **The Harvest Festival.** The square, the fire-eater, Borina at her glass, Elaraen’s lute. | “Paths entwine in Kordavos, travelers.” Card: “An AI Game Master. Real 5E rolls. Your words.” | Kordavos save, turn 3 |
| 42–52s | **The fight.** The hold doors burst and the Forest Drake comes out. The party fights it together, two or three quick hits each way. | Battle music. One shouted line from the saved turn. | To be played, see below |
| 52–55s | A hero’s move goes in. The die is thrown and spins. **Cut to black before it lands.** | The die rattles, then nothing. | The same fight |
| 55–60s | End card. | “What would you do?” “Play The Midnight Summons free in your browser.” D20Adventures.com | New |

**Sources**

- The two saves are in the desktop app’s `adventure.sqlite`. Covert Cargo is `archive` row 2. Welcome to Kordavos is the game in progress, in `save`, 14 turns in and stopped at the Dragonbone Inn. Read them, never write to them.
- The `.mkv` takes are in the private bucket, listed in `~/Desktop/Midnight Summons/ARCHIVED.md`.

**The fight**

No save has these three fighting the drake. Both choices keep the same shots and the same ending.

- **Drop in (recommended).** Start The Beast Escapes with Poppen, Thalbern and Lyra, using [Drop In](drop-in.md), and John plays it. It keeps one party for the whole story, the last typed move is a player’s own, and he can try until he likes one. His Kordavos game stays where it is.
- **Use the playtest.** Turns 21 to 23 of `welcome-to-kordavos-verified-2026-12-16.json.gz` hold a strong drake fight, but with Branka and Lyra. Milos is already down, so it is two heroes, and Poppen and Thalbern vanish from the story. An agent typed Lyra’s moves.

The festival’s own quarrel is a spare. In turn 11 Thalbern rolls a natural 1 on handing back the banner, and Barok answers, “Steel out, both of you!” Swords come out, but no one in the party strikes a blow.

**Known limits**

- The AI companion cast Lyra’s Detect Magic, so there is no typed move to show there. The spell plays as a scene.
- Only Lyra can see the crate’s glow. Show the spell’s wave and her face, and let the narrator say the rest. Do not add a glow.
- Leave out Astrid’s fate, who hides the key, and everything after the drake.
- The two saves ran on different models. Do not name one on screen.

**Also cut:** 20 seconds at 9:16 for social. The owlbear, the offer, the 10, the claws, then the unfinished roll and the end card.

## The recording process

What we have: `record:playthrough` records a whole game live, with sound. The Midnight Summons video replayed saved turns, then used a one-off `cut.py`. What is missing is recording one chosen moment, again and again, with no GM calls.

1. **Pick.** `pnpm trailer beats <save>` lists each move with its roll, result and spoken lines, so a beat is chosen by reading.
2. **Describe.** A take is a few lines of JSON: the save, the turn, the first and last beat, interface on or off, the camera and the sound levels. `trailers/hype/takes.json` holds them.
3. **Replay.** A new `replay` mode in `apps/desktop/src/autopilot.ts` gives `StagePlay` the saved turn a step at a time. It types the saved move, lands the saved dice and plays the saved result. `/dev/stage-play` already does this by hand for one save.
4. **Record.** `pnpm trailer record <take>` reuses the window, crop, sound routing and cleanup of `record-playthrough.ts`. Each take is recorded with music off, so the edit can run one score under all of it. Voice stays in the take.
5. **Cut.** `trailers/hype/cut.json` lists clips, cards, captions and music. `pnpm trailer cut` builds the 16:9 master, the vertical cut and the captions. It generalizes `~/Desktop/Midnight Summons/Recapture/cut.py`.
6. **Check.** `pnpm trailer check` fails on a black or frozen stretch that was not asked for, dropped frames, picture and sound out of step, loudness off −14 LUFS, or a caption that differs from the saved text. It also writes a contact sheet to look at.
7. **Keep.** Takes go to `~/Desktop/D20 Hype Trailer`, not `d20-playthroughs`, which deletes raw recordings after 3 days. `pnpm media:archive <folder> --prune` runs once John is done.

When a set or figure improves, record that take again and rebuild. The edit does not change.

Limits on this Mac: 8 GB of memory, so one take at a time through `scripts/heavy-lock.mjs`, with no other dev server running. Record at 1080p and 30 frames a second.

## Order of work

Nothing below starts until John says go.

1. **Keep the sources.** Copy the two saves into the trailer folder, so playing on or starting a new game cannot lose them.
2. **Prove replay on one take.** Lyra’s Detect Magic. Done when two recordings match and no GM call was made. If replay in the app fails, fall back to a dev page like `/dev/stage-play`.
3. **Rough cut.** Bring back the owlbear takes and record the pier, the gate and the festival. Use the playtest’s drake as a stand-in until John’s fight is played. Watch it with John before polishing.
4. **Record the fight** and any take the rough cut shows is weak.
5. **Finish.** Cards, captions, mix, vertical cut and checks.
6. **Publish.** John uploads. Then the gameplay post, the homepage video, and `pnpm content:video add`.

## Review

- Muted on a phone: can you tell that someone typed a move, a die decided it, and the world changed? Can you tell the same three people are in every scene after the title?
- Does the first 3 seconds work with no context?
- With headphones: every spoken line is clear over the score.
- Does the cut to black make you want to know the roll?

## Credits

The game’s score is CC BY 4.0 (Kevin MacLeod, and “Epic departure” by Of Far Different Nature). The video description must carry the credits from `public/stage/sounds/SOURCES.md` for each track used.

## Open decisions

- The fight: John plays the drake through Drop In, or we use the playtest.
- The opening: keep the owlbear, or start on the riverboat.
- Which sets to show. An Opus 5.6 version of the docks, where the drake fight happens, sits beside the one in play. Promote it first, or record what is in play now and record again later.
