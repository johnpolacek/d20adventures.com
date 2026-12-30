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

Both days as they play now, after the lighting changes of 26 December. Fresh judges, blind to the round, against a painting of each camera. Then both went back through the loop. The bar is 8.

| View | As it played | Now |
|---|---|---|
| Funeral, bier | 5.4 | 8.0 |
| Funeral, square | 8.2 | 8.8 |
| Dawn, balcony | 6.5 | 8.1 |
| Dawn, square | 7.2 | 8.2 |

- The funeral took four rounds. The last beat the one before it side by side on both views, and lost nothing that should have stayed.
- The dawn took five rounds and a polish. Round 5 beat round 3 side by side on both views. The polish matched it in the square and beat it on the balcony, and lost nothing that should have stayed.
- Its judges differ by about a point. Round 4 scored 8.5 and 8.6 but lost to round 3 side by side, and round 5 scored 7.5 and 7.7.
- The looks before this are kept as 29 December in the Asset Library.
- The great house has a carved balcony on scooped brackets, and a nailed door. The bier has worn, moulded steps, a redder coffin and a black wool pall with a gold scroll hem.
- At dawn the orange banners are sewn: an oak and a stag in brown wool, stitched on, between gold cords. A low sun crosses the near stones and the left stall.
- The stone, paving, wool and wax have finishes of their own: `squareOld`, `squareCarved`, `squarePale`, `squarePaving`, `squareWool`, `squareBead` and `squareWax` in `asset-library/alternatives/harvest-fair-surfaces.ts`.

Still short, worst first:

- Funeral: the balcony’s edges are ragged up close and its stains faint. The pall is a little smooth and bunches along the coffin’s foot. The candles read as brass, and the ivy on the left house is lost in shade. Paving in the shade has slight green and purple tints.
- Dawn: the balcony’s brackets are plain tubes under a flat drum and want a carved scroll. The curtains are a flat, bright red. The door’s nails make a regular grid. The castle is too tan and clear, and its flags seem to float. The red banners want creases.

## Cost

`scripts/stage-verify.ts`, every camera of both encounters, with the cast and motion. Other work shared the Mac.

| Encounter | Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|---|
| The new dawn | Balanced | 47.1 fps | 189 | 2.48M | 81 |
| | High | 45.3 fps | 183 | 2.48M | 82 |
| Vengeance of the Blackthorn | Balanced | 44.4 fps | 178 | 2.48M | 170 |
| | High | 29.9 fps | 183 | 2.48M | 171 |

## Remaining flaws

- The mountains are smooth, waxy spikes. They want ridges, scree and broken snow.
- The castle is one even beige. It wants weathered, varied stone, deeper shade between its towers and pale haze at its foot.
- The great house repeats the same bay all the way across. It wants a break in its front and a way past it.
- The shade on the left of the funeral is heavy and hides the house fronts.
- The banners are clean and their crests are rounded blobs. The yellow baskets on the stalls are copies of each other.
