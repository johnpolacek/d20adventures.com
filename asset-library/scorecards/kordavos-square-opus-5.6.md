# Opus 5.6's great square of Kordavos

2026-12-25. A fresh build of the square, at dawn and on the day of the funeral. The game has played it since 27 December 2026.

## What it is

- A wide market square of worn pale stones, between tall timber and stone houses with clay roofs, balconies and window boxes.
- The great house closes its far end, with its balcony, dormers and banners. The castle stands on its hill behind, with towers all round and snow peaks past it.
- At dawn the first light takes the great house, its orange banners and the bunting, and leaves the square in blue shade.
- On the day of the funeral the banners are black, the guard lines the way and a coffin waits on its bier under a noon sun.
- Stalls under cream cloth, flowers, climbing roses, trees and crimson standards fill the near corners. The funeral’s crowd is larger than the one in play.
- `asset-library/alternatives/city-square.ts` holds both looks, the materials and the layout. The houses, hall, castle, peaks, bier, banners, trees and paving are in `packages/stage/src/builders/lanes.ts`, which the lower city shares.
- Marks, cameras, solids and the plan match the version in play. `asset-library/city-square.test.ts` checks this.
- The camera sees farther here, 1,500 m, for the peaks.

## Scores

Scored on the funeral's opening view against the adventure's own picture of the square, which the page already shows. A fresh judge each round. The bar is 8, and five rounds and a polish did not reach it. Dawn has no picture of its own and is not scored.

| Shot | Round 1 | 2 | 3 | 4 | 5 | Polish |
|---|---|---|---|---|---|---|
| The square | 5.1 | 5.7 | 5.9 | 6.3 | 6.8 | 6.5 |

- Round 5 scored higher but lost to round 4 side by side, so it was not kept as it stood.
- The polish beat round 4 side by side and passed preservation. It is the build that was kept.
- After it a dotted shadow edge and one blank wall were fixed, and leaves, tiles and far peaks were thinned to meet the triangle limit. These were not scored, and they passed a second preservation check.
- The paving, the houses with their banners, and the stalls with the crowd pass, two of them narrowly. The castle and mountains fail.

Blind against the version the game plays, with the finished build:

| View | Closer to the painting | The better game |
|---|---|---|
| The funeral | Opus 5.6 | Opus 5.6 |
| Dawn | No painting | Opus 5.6 |

The final judge's worst flaw here was the great house: a wide, evenly repeated front that walls off the square, with the castle and smooth mountains sitting pasted on top of it.

## Scored again, 29 December 2026

Both days as they play now, after the lighting changes of 26 December. Fresh judges, blind, against a painting of each camera. Neither has been looped since. The bar is 8, and both sets draw up to 2.47M of their 2.5M triangles, so new shapes must replace old ones.

| View | Score |
|---|---|
| Funeral, bier | 5.4 |
| Funeral, square | 8.2 |
| Dawn, balcony | 6.5 |
| Dawn, square | 7.2 |

- Funeral, worst first: the pall needs woven cloth and a crisp gold scroll hem. The candle stands need tripod feet, collars and drip pans. The bier’s stone is near white, the frame is overexposed, and the coffin’s trim is bright yellow.
- Dawn, worst first: the banner’s emblem is crude. No gold sun rakes the near paving, the left stall is black, and the sky is too deep a blue. Light leaks round the door arch, and the curtains are a flat bright red.

## Cost

`scripts/stage-verify.ts`, every camera of both encounters, with the cast and motion. Other work shared the Mac.

| Encounter | Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|---|
| The new dawn | Balanced | 51.4 fps | 184 | 2.37M | 91 |
| | High | 41.7 fps | 214 | 2.49M | 92 |
| Vengeance of the Blackthorn | Balanced | 49.8 fps | 182 | 2.41M | 185 |
| | High | 40.7 fps | 206 | 2.44M | 186 |

## Remaining flaws

- The mountains are smooth, waxy spikes. They want ridges, scree and broken snow.
- The castle is one even beige. It wants weathered, varied stone and deeper shade between its towers.
- The great house repeats the same bay all the way across. It wants a break in its front and a way past it.
- The paving has wide, even joints and little wear.
- The shade on the left of the funeral is heavy and hides the house fronts.
- The banners are clean and their crests are rounded blobs. The yellow baskets on the stalls are copies of each other.
