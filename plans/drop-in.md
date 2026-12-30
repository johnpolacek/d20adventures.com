# Drop In

Opened 2026-12-25. Status: the start and the command are built, with recording. The Drop In screen is not. Start any encounter with any heroes and play it, for testing and for recording.

Example: the drake fight with Thalbern, Lyra and Poppen, everyone at full health, in one command or a few clicks. Today that takes playing about 20 turns first.

## What exists

- `scene:probe` starts at any encounter by changing the pack’s `startEncounterId`, seeds flags and earlier turns, then plays by script. It never opens the game.
- `playtest` has `--seed-save`, `--party`, `--ai` and `--auto-level`, also without the game.
- The app’s `start` command (`apps/desktop/runtime/game.ts`) takes a party and who plays each hero. It always opens at the first encounter.
- `partyFor` (`apps/desktop/runtime/heroes.ts`) accepts the adventure’s own premades and the player’s roster, within its player limits.
- `D20_DATA_DIR` gives a dev app its own saves. `record:playthrough` already uses it.

So the work is one shared way to start, and two ways to reach it.

## How it works

**One shared start.** The `start` command takes an optional `dropIn`:

| Field | Meaning | Default |
| --- | --- | --- |
| `encounter` | Where to begin | Required |
| `flags` | What happened before, as world flags | The adventure’s own opening flags |
| `story` | A line or two the GM is told about the road here | None |
| `strangers` | The heroes have not met | False, they know each other’s names |
| `level` | The level the heroes play at | The encounter’s own, or the adventure’s |

The runtime builds the opening turn at that encounter with the code that builds the first one now, so its floor, NPCs, variants and `onEnter` all apply. From then on it is a normal game: real GM, real rules, real saves.

**Any heroes.** A drop-in party may hold a premade from any adventure or a hero from the roster, in any mix. It skips the adventure’s player limits and its list of races and classes, up to the places the scene has to stand them, 6 at the drake. Heroes come at the adventure’s level, at full health, with their own gear. Each is played by the person or by the AI.

**Development only.** The runtime refuses `dropIn` in a shipped build, so a player cannot skip the story or reach a paid adventure’s ending. A test holds that.

## Two ways in

1. **In the dev app:** a Drop In screen. Pick the adventure, the encounter and the heroes, set who plays each, press Start. A last-used list makes the second time one click. Starting archives the game in progress, as New Game does now, and it can be resumed.
2. **From the terminal:** `pnpm drop the-beast-escapes --party thalbern,lyra,poppen`. It uses its own data folder, so John’s saves are never touched. `--ai lyra` hands a hero to the AI. `--record` opens the 16:9 recording window and captures picture and sound.

**Watch an AI play it.** A persona and a goal play every hero not on `--ai`, in a window you can watch and turn the camera in:

```sh
pnpm drop temple-skirmish --persona faithful --goal "Shove a cultist, then win the fight." --rounds 3 --yes
```

- The personas are `faithful`, `munchkin`, `staller`, `sneak` and `tactician` (`packages/gm-core/src/playtest/personas.ts`). The goal comes before the persona’s habits. `faithful` is used when only a goal is given.
- `--ai` is something else: those heroes are the game’s own companions, who follow the party’s lead and have no goal of their own.
- It prints what it may spend first, and starts only with `--yes` or a yes in the terminal. It stops once `--rounds` have been played and read, 3 unless told, and `--max-calls` is a hard stop on the player and the GM together, twice the estimate unless told.
- The dice are real. At the end it lists silent turns and lost damage found in the save, and the app closes. `--stay` keeps the window open.
- To check rules without a window, which is faster, use `playtest --adventure <id> --persona <id> --goal "..."`.

Named setups live in `apps/desktop/scripts/drops.json`, such as `drake`, so a good one can be used again: `pnpm drop drake --record`.

## Skirmishes

A skirmish is a battle that belongs to no story, for testing combat and for filming it. It opens with initiative rolled and ends when one side falls. The first is `temple-skirmish`, Last Stand in the Forgotten Temple.

```sh
pnpm drop temple-skirmish                                  # play it, four heroes at level 3
pnpm drop temple-skirmish --party thalbern,lyra --level 5  # other heroes, another level
pnpm drop temple-skirmish --record                         # record it as you play
pnpm drop temple-skirmish --record --live --seconds 600    # heroes’ lines from reply.json files
pnpm dev:vr:preview temple-skirmish                        # the same fight in VR, on the table and at life size
```

Every skirmish is an encounter of one internal adventure, `skirmishes`, so it plays by the same rules, GM and stage as any other. To add one:

| What | Where |
| --- | --- |
| Title, opening lines, foes and how each fights, light, GM notes | `content/settings/realm-of-myr/adventures/skirmishes/encounters/<id>.md`, with `mode: "combat"` and a transition to a short closing encounter, or the game never ends |
| Set, place name, heroes’ places, battle music (`score`) | `packages/stage/src/stagings/skirmishes/scenes.json` |
| Marks and shots | `packages/stage/src/stagings/skirmishes/<id>.json`, with its line in `packages/stage/src/sets/index.ts` |
| Figures | `packages/stage/src/stagings/skirmishes/figures.json` |
| Default heroes, their level, the road there | `apps/desktop/scripts/drops.json`, under the skirmish’s own id |

Then run `pnpm stage:plans`. `skirmishProblems` in `apps/desktop/scripts/skirmish.ts` says what is missing, in the tests and before `pnpm drop` opens the app. For `pnpm dev:vr:preview`, a short name goes in `scripts/vr-preview-target.mjs`.

- **No spoilers.** A skirmish may be filmed, so it names nothing from an adventure for sale. A test holds the list of words. A shared NPC whose sheet tells its story gets a plain one in `skirmishes/npcs`, under the same id.
- **Never shipped.** Only `pnpm drop` builds the skirmishes in, with `prepare:runtime --skirmishes`. After a drop, run `pnpm --filter @d20/desktop prepare:runtime` before the desktop tests, or the lists of adventures they check hold one too many.

## Recording with it

- John plays the fight himself, as many tries as he likes. The waits on the GM are cut, as `record:playthrough` does now.
- Each try is saved. The best one becomes the source for the replay in [hype-trailer.md](hype-trailer.md), so its shots can be recorded again without the GM.
- The dice stay real. No setting picks a roll for a recording.

## Order of work

1. **The start. Done.** `apps/desktop/runtime/drop-in.ts`, with tests: it opens at the encounter, takes a mixed party, seeds flags, and is refused in a shipped build. `scene:probe` uses it. Its lead hero now starts at the scene’s level, where before they were left a level behind.
2. **The command. Built.** `pnpm drop` (`apps/desktop/scripts/drop.ts`), on port 1424 with its own data folder. Still to prove in the app, on the drake with Thalbern, Lyra and Poppen.
3. **The screen.** Drop In in the dev app.
4. **Recording. Done.** `pnpm drop drake --record --live` recorded a whole fight. `--record` hands the drop to `record-playthrough.ts` and stops when the app is quit. `record:replay` records rounds of a save being read again, with no GM, and `--seconds 60` stops either one early.

Step 2 is enough to play the trailer’s fight. Step 4 is enough to record it.

## What to watch for

- **Heroes a scene was not staged for.** Thalbern has his own place at the drake, in the party shot. In the other Kordavos scenes he takes a free place or the spare one.
- **Scenes that lean on earlier ones.** Without history the GM knows only the adventure’s premise. `story` and `flags` cover most of it. A scene that needs more can copy turns from a save, as `scene:probe` does.
- **Exits.** A dropped-in game plays on into the next encounter. Flags left unset may close some exits, as they would for a party that never did those things.
- **Usage.** Each try is live play and spends GM usage. No one plays the heroes for you unless `--ai` or `--persona` is set.

## Later, if wanted

- Jump from the current save: keep its heroes, gear and story, and move them to another encounter.
- The same screen on the website’s dev server.
