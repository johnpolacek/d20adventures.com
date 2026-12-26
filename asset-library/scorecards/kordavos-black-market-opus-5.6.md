# Opus 5.6's Black Market

2026-12-25. A fresh build of the Black Market in Kordavos. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A painted wall across the end of a dead court, with one carved arch and a dirty gold curtain tied back from the dark.
- Behind it a lane roofed in patched sail, blue with smoke. Every lamp stands over something stolen.
- The boards are heaped with swords, bowls, coins, gems, bones, masks, bottles and birds in cages.
- Old leaning houses of the lower city stand over both, three storeys near the arch and two behind.
- `asset-library/alternatives/market.ts` holds the look, the materials and the layout. The shapes are in `packages/stage/src/builders/nightmarket.ts`, on the houses and wet paving of the lower city.
- Its painted wall, carved band, curtain and smoke are painted by `scripts/stage-textures-market.mjs`.
- Marks, cameras, solids and the plan match the version in play. `asset-library/market.test.ts` checks this.

## Changes outside the place

- A leaning house in the lower city now has a floor under each storey, so no sky shows between them.

## Scores

Scored on three views, each against the picture the page already shows for it. A fresh judge each round. The bar is 8.

| Shot | First | Kept |
|---|---|---|
| The gate | 4.1 | 7.2 |
| The lane of stalls | 6.1 | 7.3 |
| The treasure counter | 5.8 | 7.1 |

- The kept gate beat the round before it blind, with nothing lost that should have stayed. Its arch, broken stone and smoke pass. Its curtain narrowly fails.
- One round of the gate and one of the stalls lost to the round before them, and were undone.
- The kept stalls beat the last good round blind on both views, again with nothing lost.
- After that, one trader’s lamp moved nearer their face, and two cloths on the draper’s board stopped cutting into each other. Neither was scored again.
- The loop stopped there at its round limit, short of the bar of 8.

Blind against the version the game plays, with the finished build:

| View | Closer to the painting | The better game |
|---|---|---|
| The gate | Opus 5.6 | Opus 5.6 |
| The lane of stalls | Opus 5.6 | Opus 5.6 |
| The treasure counter | Opus 5.6 | Opus 5.6 |

The final judge's worst flaws here were a carved arch too crisp and even, a near left stall that sinks to black, and crates whose tops bend over their edges.

## Cost

`scripts/stage-verify.ts --interior`, every camera, with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| The gate, balanced | 29.0 fps | 191 | 2.25M | 49 |
| The gate, high | 15.4 fps | 201 | 2.25M | 52 |
| The lane, balanced | 28.9 fps | 221 | 2.42M | 45 |
| The lane, high | 18.1 fps | 226 | 2.42M | 51 |

The widest view of the gate first read 10.9 fps on a busy Mac. Timed again by itself it held 21.7. The table has the slowest of the rest.

**2026-12-25.** Balanced on an M3, 1440 × 900 at a fixed resolution, with motion and the 3D crowd. Slowest camera in fps:

| Encounter | Before | After |
| --- | ---: | ---: |
| The gate | 13.3 | 36.6 |
| The lane | 19.3 | 34.4 |

What changed is in [stage-fps-climb.md](stage-fps-climb.md#rebuilt-kordavos-streets-market-and-auction-2026-12-25).

## Remaining flaws

- The curtain at the gate reads as clean gold satin. It needs brown and grey water stains, faded crests and a rough finish.
- The sky over the lane is greyer than the painting’s, and the haze under it is darker.
- The crowd lines the sides of the lane and leaves the middle bare. The painting is packed wall to wall.
- The awnings have no cold wet edge, and the near left one is a black shape.
- The gold cloth on the treasure counter looks printed. It needs a fine weave and crumpled folds.
- The two purses in front of it are too smooth and regular.
- The far fronts are flat shapes in the haze, with no beams or lit windows.
