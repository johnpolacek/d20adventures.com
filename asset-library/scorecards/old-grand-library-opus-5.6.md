# Opus 5.6's Old Grand Library

2026-12-25. A fresh build of the great library of Kordavos by day, with its readers in. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A long nave of black carved wood and old gold under a dome of coloured glass. Daylight falls from the high windows and lies on a red carpet.
- The piers are eight-sided bookcases with a fluted column and a gilt statue on each. Galleries of books run down both sides behind them.
- Every shelf is dealt its own books. They differ in height, depth, colour and lean, with sets, gaps, piles and racks of scrolls among them.
- Gilt lamps light the stacks. Open books lie on carved desks there, and candles stand on the readers' tables in the nave.
- The archives hold a long case of books and scrolls, a green desk and the warded cabinet.
- `asset-library/alternatives/old-library.ts` holds the look, the materials, the lights and the layout.
- `packages/stage/src/builders/grandlibrary.ts` holds the walls, vaults, dome, piers and galleries. `grandlibrary-fittings.ts` beside it holds the tables, lamps, doors and what lies about. `library-books.ts` holds the books, cases and carving, and `library-figures.ts` the statues and busts.
- `scripts/stage-textures-library.mjs` makes the textures. `scripts/stage-library-figures.mjs` makes the statues and busts.
- Marks, cameras, solids and the plan match the version in play. `asset-library/old-library.test.ts` checks this.

## Scores

Scored against paintings of the hall and the stacks. A fresh judge each round. The bar to pass is 8 on both shots with every critical feature passing.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Hall | 5.7 | 6.6 | 7.2 | 7.5 | 7.5 |
| Stacks | 5.6 | 7.2 | 7.1 | 7.4 | 7.7 |

- It did not reach the bar. It stopped after round 5, the last allowed. The last two rounds each gained under half a point.
- Every critical feature passed in the hall in round 5, the dark carving narrowly. In the stacks, the lamps and their warm pools failed.
- Each round beat the best before it on both shots. Round 3 first lost in the stacks for flat brown daylight, was fixed, and then won.
- Preservation failed on both shots in every round from 2 to 5. Changes were missing from the notes each time, and in round 5 the note was wrong about the posts, the pilaster and the left aisle.
- Three faults were mended after round 5 and not scored again. Scrolls floated in their racks, the gallery posts were blank, and books showed through the corners of the piers.

Blind against the version the game plays:

| Shot | Closer to the painting | The better game |
|---|---|---|
| Hall | Opus 5.6 | Opus 5.6 |
| Stacks | Opus 5.6 | Opus 5.6 |

The final judge's worst flaws here: the upper galleries and side aisles of the hall sink into near black, and the light in the stacks is too even, with gilt scrolls that look stamped on.

## Cost

`scripts/stage-verify.ts`, every camera of both encounters, with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 43.5 fps, hall | 210, hall | 2.42M | 76 |
| High | 32.6 fps, hall | 214, hall | 2.43M | 84 |

- Round 4 was over the triangle budget in the hall. Round 5 draws only the spines of far books and leaves out ornament that is too far off to read.

## Remaining flaws

- The lamps in the stacks light their bay almost evenly. Each wants a hot amber core and a short pool on the nearest books.
- The doorway and balcony at the end of the nave look straight and thin from the hall. The painting has a heavy bowed balcony.
- Vaults and columns lean to navy. The painting is black brown with blue only where the light is cool.
- The gilding covers its bands evenly. Bright gold belongs on raised edges, with darker hollows.
- The pilaster panels in the stacks are plain grey brown, and the gold panels on the piers' pedestals look cut out.
- The herringbone floor is even and clean. It wants wear, darker joints and some sheen.
- Some spines are too clean, and the blank cream labels repeat.
