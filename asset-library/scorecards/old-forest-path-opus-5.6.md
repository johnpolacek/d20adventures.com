# Opus 5.6's old forest path

2026-12-24. A fresh build of the path where Covert Cargo ends, among the oldest trees in the Valkarr. It stands beside the current version in the Asset Library. Since 2027-01-01 the adventure ends at [the riverside](valkarr-riverside-opus-5.6.md) instead, so the game plays neither.

## What it is

- Squat, burled oaks with moss to their knees. Their roots arch off the trunk, run over the moss and cross the trail.
- A narrow, damp trail that the moss keeps breaking into, with small plants, stones, ferns and fallen leaf beside it.
- Low gold sun falls through gaps in the leaves. Behind the near trees, rank after rank of trunks fade into blue mist.
- `asset-library/alternatives/elder-path.ts` holds the look, the materials and the layout. The trees, the floor and the log are in `packages/stage/src/builders/elderwood.ts`, made to be used again.
- `scripts/stage-textures-road.mjs` makes the textures.
- Marks, cameras, solids and the plan match the set. `asset-library/elder-path.test.ts` checks this.
- One small change to the engine. An image material can be `matte`, so dark moss in strong sun keeps its colour and does not wash grey.

## Scores

Scored against the encounter's own art, which the page already shows. A fresh judge each round. The bar is 8, and five rounds did not reach it.

| Shot | First pass | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| The path | 4.2 | 5.3 | 4.7 | 5.0 | 5.0 | 5.7 |
| Looking back | 4.0 | 3.8 | 3.8 | 4.2 | 4.4 | 5.2 |

- Blind, each round beat the best before it in both shots, except round 2, which lost the path. Moss made of cards read as shingles there, so it became a painted skin.
- Round 5 first lost the path and failed preservation in both shots. A change to the tufts had reshuffled the trees. Round 4's shapes came back under the new surfaces, and it then won both and passed. The scores are for that build.
- After round 5 it was trimmed to fit the triangle budget and its glow turned down. A preservation check passed. It was not scored again.
- Blind against the version the game plays, round 5 won both shots, both as the closer match to the art and as the better game.

Passing on the path: the roots, and the depth and light, both narrowly. Failing: the trunks and the floor. Looking back passes none of its four.

## Cost

`scripts/stage-verify.ts`, every camera, with the cast and motion.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 22.7 fps, thalbern | 91 | 1.48M | 99 |
| High | 20.1 fps, path | 95 | 2.39M | 102 |

The two slowest are single dips while other work loaded the Mac. The other twelve views ran at 34 to 61 fps. The path ran at 41 fps on High in a quieter run, before the trim.

## Remaining flaws

- The moss is one even fur. It needs ragged clumps and hanging fringes with near black bark between them.
- The front root in the look back is a blunt stump with twigs on it. It needs tapered forks and buried ends.
- The trail is flat and grainy, with cut edges. It needs stones, wet patches and creeping moss.
- Far trunks in the look back are pale and flat. They need dark ranks with bright slits between.
- The canopy has no bright opening, and its leaves hang in flat clumps.
