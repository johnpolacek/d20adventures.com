# Opus 5.6's hideout for Silverhand

2026-12-25. A fresh build of the back room where the party meets Silverhand. The game has played it since 27 December 2026.

## What it is

- The low back room of a dead warehouse on the water: tarred boards on heavy ship’s timber.
- The moon falls through a grating onto whoever sits at the head of the long table.
- One tall candle in a pewter dish burns in front of him. Every other lamp hides behind old sail.
- Cargo stands down both sides under oilskin and rope, with crates, bales, casks, crossbows and three rats.
- `asset-library/alternatives/hideout.ts` holds the look, the materials and the layout. The shapes are in `packages/stage/src/builders/hideout.ts`.
- Its oilskin, lamplit sail and harbour night are painted by `scripts/stage-textures-hideout.mjs`. Boards, oak, brass and iron come from the tavern and the watchhouse cell.
- Marks, cameras, solids and the plan match the version in play. `asset-library/hideout.test.ts` checks this.

## Scores

Scored on three views, each against the picture the page already shows for it. A fresh judge each round. The bar is 8.

| Shot | First | Round 3, kept |
|---|---|---|
| Silverhand | 5.1 | 5.5 |
| The room | 6.3 | 6.4 |
| The table | 6.2 | 6.8 |

- Round 3 beat the first build blind on all three views, with nothing lost that should have stayed.
- Rounds 4 to 6 remade the candle, sack, sheeting and light. Blind readers liked them less, so round 3 went back in.
- After that only the light on the people was raised, to meet the bar. One amber lamp by the crates moved nearer and brighter, and the cold rim on the figures is stronger.
- The loop stopped there as stalled, short of the bar of 8.

Blind against the version the game plays, with the finished build:

| View | Closer to the painting | The better game |
|---|---|---|
| Silverhand | Opus 5.6 | Opus 5.6 |
| The room | Opus 5.6 | Opus 5.6 |
| The table | Opus 5.6 | Opus 5.6 |

The final judge's worst flaws here were the light on Silverhand, which is blown out, and side walls that fall to pure black.

## Scored again, 29 December 2026

The room as it plays now, after the lighting changes of 26 December, then five more rounds. Fresh judges, blind to the round, against a painting of each camera. The bar is 8.

| View | As it played | Now |
|---|---|---|
| Silverhand | 4.9 | 6.2 |
| The room | 7.3 | 8.1 |
| The table | 6.8 | 7.5 |

- Round 4 is kept. It beat round 1 side by side on every view, and round 1 beat the look that played.
- Round 5 made the sheeting shine like wet plastic, so it went back out.
- Silverhand’s view scored between 6.2 and 7.2 over the rounds with little changed in it. The judges differ by about a point.
- The look before this is kept as 28 December in the Asset Library.

Still short, worst first: thick splintered plank ends on the table, a chart with a clear edge, stepped rings on the cartridges, coins that read as holes, and moonlight that fans out as it falls.

## Cost

`scripts/stage-verify.ts --interior`, every camera, with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 53.5 fps | 133 | 0.86M | 45 |
| High | 42.6 fps | 139 | 0.86M | 47 |

## Remaining flaws

- The moonlight on Silverhand is blown out and ghostly. The coins beside him are flat discs that don’t read as metal.
- The side walls and corners go to pure black, so much of the cargo is lost.
- The tabletop has a wide blue sheen that looks lacquered. It should be matte and near black away from the candle.
- The candle’s wax is chalky, with no amber glow in its top.
- The sheeted cargo looks like boulders and foil. It needs broad folds, hems and rope that bites in.
- Moonlight from the grating leaves hard, chalky squares on the scroll case and the table.
- The pale sack is too clean and bright.
- Straw far down the table breaks into bright dashes.
