# Opus 5.6's Marquis Road

2026-12-24. A fresh build of the Marquis Road, on the hillside with Dmitri's caravan and farther on under the giant trees where Borina sets out her table. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- The old Asterian highway, half lost under a cart road. Its kerb is broken, turf creeps over it, and sunken flags show through the gravel.
- A wooded bank on one side and a long fall to the Mordava on the other, with a town, pale crags and spruce slopes in the haze.
- Farther on, giant fluted trunks shut out the sky. Soft round lights show through the leaves behind Borina. Her table has a patterned carpet, painted cards, a raven's feather, an embossed cup and a ball of glass with a brown country floating in it.
- `asset-library/alternatives/high-road.ts` holds the look, the materials and the layout. The land, spruces, oaks and road are in `packages/stage/src/builders/highroad.ts`. The wagons, shrine, milestone, table and lantern are in `roadside.ts` beside it. The trees, road and land are made to be used again.
- `scripts/stage-textures-road.mjs` makes the textures.
- Marks, cameras, solids and the plan match the set. `asset-library/high-road.test.ts` checks this.
- Two small changes to the engine. A crystal `orb` can show a picture inside it, and `fire` has a `glint` form for lights far out of focus.

## Scores

Scored against each encounter's own art, which the page already shows. A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | First pass | Round 1 | 2 | 3 | 4 | 5 | Final |
|---|---|---|---|---|---|---|---|
| Caravan | 5.4 | 6.2 | 7.1 | 6.9 | 6.5 | 7.2 | 7.1 |
| Fortune-teller | 4.8 | 5.8 | 6.3 | 6.3 | 6.3 | 6.8 | 6.5 |

- Blind, rounds 1, 2 and 3 each beat the one before in both shots.
- Rounds 4 and 5 won the fortune-teller and lost the caravan, where new spruces read as solid cones. The final build went back to round 3's spruces and kept the rest. It beat the best so far in both shots.
- The fortune-teller did not change between round 5 and the final build. The gap between 6.8 and 6.5 is the judges'.
- Preservation passed at round 5 and on the final build. Rounds 2 to 4 failed only on changes left off the list the reader was given.
- Blind against the version the game plays, the final build won both shots, both as the closer match to the art and as the better game.

Passing on the final build: the road's near ground, the oak boughs, the sky and distance, the crystal ball and the table.

Still failing: the near spruces, the great trunks behind Borina, and the light and ferns around her.

## Cost

`scripts/stage-verify.ts`, every camera in all three encounters, with the cast and motion.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 39.9 fps, the-fortune-teller borina | 145 | 1.7M | 61 |
| High | 30.3 fps, return-to-the-city thalbern | 149 | 2.45M | 62 |

## Remaining flaws

- The near spruces are ragged. They need even, drooping tiers that widen to the base.
- The broad trees are one leaf in one size, and too yellow in the shade.
- The trunks behind Borina are smooth columns. They need furrows and flared feet.
- The lights behind her have rims. They should melt into the gaps between leaves.
- Lit bark on the great trunk breaks into short streaks up close.
