# Opus 5.6's Kordavos riverfront

2026-12-24. A fresh build of the eastern quay, from the day the party lands to the night the fugitives leave. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A stone quay in low gold sun. Merchants’ houses with arcades, open top floors and tiled roofs line one side.
- Gilded merchant ships lie along the other, with carved sterns, lanterns, sails and full rigging.
- Behind them the city climbs in haze to its castle, past a river temple with a dome.
- Porters, merchants and children work the quay. Hands load the ships and row the boats.
- The seal of House Blackthorn is on the postern only in its own encounter. Before dawn the quay is empty and the lamps are lit.
- `asset-library/alternatives/quayside.ts` holds the look, the materials and the layout. The ships are in `packages/stage/src/builders/quayships.ts`, the buildings and cargo in `quayside.ts` beside it. Both are made to be used again on the docks and in the lower city.
- `scripts/stage-textures-quay.mjs` makes the textures.
- Marks, cameras, solids and the plan match the version in play. `asset-library/quayside.test.ts` checks this.

## Changes outside the place

- A solid kept for a row of things now keeps every thing in the row (`hold` in `packages/stage/src/builders/wild.ts`).
- A crowd can stay out of the water’s reflection (`mirrored: false` in `packages/stage/src/figures/crowd-figures.ts`). No other place uses it.
- New places from Opus 5.6 now need one line in `asset-library/alternatives/made.ts`.

## Scores

Scored against the encounter’s own art, which the page already shows. A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | First pass | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| The city | 5.2 | 6.9 | 5.6 | 6.5 | 6.4 | 6.9 |
| The quay | 5.0 | 6.7 | 5.3 | 6.9 | 7.3 | 7.3 |

- Blind, every round beat the best before it on both shots, except round 2, which lost.
- Rounds 1 and 2 failed preservation. Rounds 3, 4 and 5 passed.
- After round 5 it was trimmed to fit the triangle budget. A preservation check passed on all four shots. A second, smaller trim was checked only by its builder. It was not scored again.
- Blind against the version the game plays, it won both shots, as the closer to the art and as the better game.
- The final judge’s worst flaws were streaky marbling in the city’s water and thick, evenly yellow gilding on the quay.

At round 5 the quay passes all four of its critical features. The city passes the ship, the stone quarter and the working quay. It fails the light and the depth.

## Cost

`scripts/stage-verify.ts`, every camera, with the cast and motion.

| Encounter | Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|---|
| The Eastern Quay | Balanced | 55.7 FPS | 186 | 1.40M | 90 |
| The Eastern Quay | High | 37.7 FPS | 190 | 1.40M | 92 |
| Down the Mordava | Balanced | 54.7 FPS | 204 | 1.35M | 90 |
| Down the Mordava | High | 35.6 FPS | 214 | 2.49M | 92 |
| The Fugitives | Balanced | 33.6 FPS | 185 | 1.58M | 60 |
| The Fugitives | High | 19.9 FPS | 189 | 1.58M | 63 |

- The Fugitives was measured before the last trim, which only took things away.
- The crowd’s figures had not loaded when The Eastern Quay was measured. With them it draws what Down the Mordava does.

## Remaining flaws

- The river has no path of gold light on it, and its pattern is even.
- No bridge closes the view upriver.
- The gilding on the near stern is mottled in close-up.
- The paving in the foreground is bare. The bales are all alike.
- The far castle is plain.
