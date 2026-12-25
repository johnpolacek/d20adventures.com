# D20 Adventures hype trailer

Opened 2026-12-24. Status: plan, nothing recorded yet. The last video, [The Midnight Summons](midnight-summons-video.md), showed one adventure in two minutes. This one sells the whole game in 60 seconds.

## The idea

**You type a move. The die lands. The world answers.** Three times, each bigger than the last. The third time, we cut before the answer.

Every move, roll and result comes from a saved game. The rolls below are the ones that happened.

## What “matches the actual gameplay” means

- A typed move, its roll and its result come from the same saved turn, in that order.
- Cuts may remove waiting. They never change an outcome or join a roll to another turn’s result.
- Pictures come from the game running live, on the sets and figures players get that day. No generated video. No Asset Library looks that are not in play.
- Shots without the interface use the game’s own Hide UI key (H). At least half the running time shows the interface.
- Narration is the game’s narrator reading the saved text. Captions match it word for word.
- Music and effects come from the game. The edit may move them.
- The end card promises only what a visitor can do. The Midnight Summons is free in the browser. The other adventures are hosted from the desktop app.

## The cut, 60 seconds, 16:9

| Time | Picture | Words and sound | Source |
| --- | --- | --- | --- |
| 0–3s | The owlbear fills the frame and shrieks. | Its shriek, then silence. | `roar.mkv` |
| 3–6s | Thalbern in the ferns, the action box open. | Card: “What would you do?” | `hide.mkv`, `offer.mkv` |
| 6–13s | He offers his rations. The die stops on 10. It needed a 19. | “Easy, friend.” The owlbear only shrieks louder. Claws. | `offer.mkv`, `friend.mkv` |
| 13–16s | Black, then the D20 Adventures mark. | The score starts on the claw hit. | New |
| 16–26s | The riverboat cabin. Silas blocks the door. Someone types “Thalbern shoots Reinhard through the open window.” Natural 20. The arrow hits. | “No loose ends.” Keys, bowstring, thunk. | Covert Cargo, turn 3 |
| 26–35s | Kordavos, five shots on the beat: the gate, Harvest Square, the black market auction, the masquerade ball, the temple vault. No interface. | Card: “An AI Game Master. Real 5E rolls. Your words.” | New |
| 35–45s | The hold doors burst and the Forest Drake comes out. Branka steps in front of it. Her hammer lands. | “This thing comes through me first.” “Down you go, lizard.” | Kordavos, turns 21 and 22 |
| 45–49s | The drake rolls a natural 20. Branka goes down. | The music drops out. | Kordavos, turn 23 |
| 49–54s | Lyra stands up alone, staff lit. Her die is in the air. **Cut to black before it lands.** | “Over here, beast! Leave them be!” | Kordavos, turn 23 |
| 54–60s | End card. | “What would you do?” “Play The Midnight Summons free in your browser.” D20Adventures.com | New |

Turn numbers count from 0 in `covert-cargo-verified-2026-12-16.json.gz` and `welcome-to-kordavos-verified-2026-12-16.json.gz`, under `apps/desktop/scripts/playtests/`. The `.mkv` takes are in the private bucket, listed in `~/Desktop/Midnight Summons/ARCHIVED.md`.

Known limits:

- Turns 3 and 21 to 23 are from playtests, where a script or an agent typed the moves. The engine’s rolls and the GM’s words are real. Do not say a person played them.
- Leave out Astrid’s death in turn 21, who hides the key, and everything after the ball.
- Lyra’s saved move in turn 23 is too long to read on screen. Show her spoken line, and leave the typing to the shorter Covert Cargo move.

**Also cut:** 20 seconds at 9:16 for social. The cabin, the typed move, the natural 20, the arrow, the end card. Crop from clean takes and set the move and the die large.

## The recording process

What we have: `record:playthrough` records a whole game live, with sound. The last trailer replayed saved turns, then used a one-off `cut.py`. What is missing is recording one chosen moment, again and again, with no GM calls.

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

1. **Prove replay on one take.** Covert Cargo turn 3, from the typed move to the arrow. Done when two recordings match and no GM call was made. If replay in the app fails, fall back to a dev page like `/dev/stage-play`.
2. **Rough cut.** Bring back the owlbear takes, record the drake fight, and put placeholders in the montage. Watch it with John before polishing.
3. **Record the rest.** The montage and any take the rough cut shows is weak.
4. **Finish.** Cards, captions, mix, vertical cut and checks.
5. **Publish.** John uploads. Then the gameplay post, the homepage video, and `pnpm content:video add`.

## Review

- Muted on a phone: can you tell that someone typed a move, a die decided it, and the world changed?
- Does the first 3 seconds work with no context?
- With headphones: every spoken line is clear over the score.
- Does the cut to black make you want to know the roll? Lyra’s was a 17. It hit.

## Credits

The game’s score is CC BY 4.0 (Kevin MacLeod, and “Epic departure” by Of Far Different Nature). The video description must carry the credits from `public/stage/sounds/SOURCES.md` for each track used.

## Open decisions

- Whose moves lead the drake fight: the saved playtest, or a new run played by John.
- Which sets to show. Opus 5.6 versions of the docks and the ballroom sit beside the ones in play. Promote them first, or record what is in play now and record again later.
