# Opus 5.6's auction hall under the Black Market

2026-12-25. A fresh build of the hall where the Black Market sells what it steals. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A round stone hall older than the city, with a gallery on carved brackets sweeping round over its arches.
- Cold light falls through the eye of the dome onto a stone stage. Warm lamps burn low in the arches behind a full house.
- 38 buyers sit in the set’s own chairs. More stand behind them and along the gallery rail.
- The wall carries fifteen small fires. Its own finish lights the stone round each one, so they cost the stage no lights.
- The same hall serves the opening of the sale, the relic and the winning bid. The lectern holds whatever is up for sale.
- `asset-library/alternatives/auction.ts` holds the look, the materials and the layout. The shapes are in `packages/stage/src/builders/auctionhall.ts`, laid out flat block by block and bent round.
- Marks, cameras, solids and the plan match the version in play. `asset-library/auction.test.ts` checks this.

## Scores

Scored on three views, each against the picture the page already shows for it. A fresh judge each round. The bar is 8.

| Shot | First | Kept |
|---|---|---|
| The hall from the stage | 5.1 | 6.9 |
| The gallery | 4.9 | 7.2 |
| The lectern | 4.6 | 6.9 |

- The hall and the lectern each beat their round 6 build blind, and the lectern beat round 7 as well. Nothing was lost that should have stayed.
- Round 7 lost the gallery blind, because a lamp had moved off one pier. That pier now glows in the stone's own finish. The gallery is level with its best round again.
- On the lectern the slab, map, candlestick and columns all pass. In the hall the back row is still too bright, and in the gallery the carving goes soft close up.
- After that the slab's thin side cracks were made whole and the grain on its broken edge no longer stretches. Neither was scored again.
- The loop stopped there past its round limit, short of the bar of 8.

Blind against the version the game plays, with the finished build:

| View | Closer to the painting | The better game |
|---|---|---|
| The hall from the stage | Opus 5.6 | Opus 5.6 |
| The gallery | Opus 5.6 | Opus 5.6 |
| The lectern | Opus 5.6 | Opus 5.6 |

The final judge's worst flaws here were chairs and floor edges near the stage that sink to black, a ceiling whose panels blur into a dark band, and the drawn look of the split in the slab.

## Cost

`scripts/stage-verify.ts --interior`, every camera, with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| The opening, balanced | 21.8 fps | 279 | 2.28M | 48 |
| The opening, high | 14.4 fps | 292 | 2.37M | 48 |
| The relic, balanced | 29.8 fps | 275 | 2.27M | 48 |
| The relic, high | 18.0 fps | 288 | 2.37M | 48 |
| The winning bid, balanced | 32.6 fps | 277 | 2.27M | 50 |
| The winning bid, high | 19.0 fps | 290 | 2.36M | 51 |

The winning bid first read 10 fps on every full view of a busy Mac. Timed again it held 19.0. The lamp by the east door stands where each scene needs it, so nobody there is too dark to read.

**2026-12-25.** Balanced on an M3, 1440 × 900 at a fixed resolution, with motion and the 3D crowd. Slowest camera in fps:

| Encounter | Before | After |
| --- | ---: | ---: |
| The opening | 14.4 | 32.2 |
| The relic | 18.0 | 39.6 |
| The winning bid | 22.6 | 39.6 |

What changed is in [stage-fps-climb.md](stage-fps-climb.md#rebuilt-kordavos-streets-market-and-auction-2026-12-25).

## Remaining flaws

- The slab's split is an even black zigzag. It should vary in width, with chipped lips and light on its inner walls.
- The slab's top is an even teal. The painting's is near black, with cold light only on the raised grain.
- The wall behind the auctioneer is still too blue, and its blocks too clear. It wants more grey and more haze.
- The map's ink is as crisp as a new print, and its small tree marks repeat.
- The books and the map case share one leather, with no wear at the corners.
- Right of the lectern the stage drops to pure black.
- The people standing at the back are as bright and colourful as the middle rows. They should dim into the dark.
- The upper wall and the wall under the gallery show every block. The painting lets them fall near black.
- The gallery's carved garlands and vines look like soft rope close up.
- The coffers in the ceiling read as thin dashes, with no depth.
- The dark upper arches have a flat grey back.
