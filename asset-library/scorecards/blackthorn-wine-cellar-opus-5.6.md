# Opus 5.6's Blackthorn wine cellar

2026-12-25. A fresh build of the cellar under the mansion. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A long rough vault on broad stone ribs, each lit gold from below by candles on its piers.
- Great oak casks with worn iron hoops lie stacked down both sides, under shelves of hundreds of bottles. Some casks carry the house's tree, burnt into the wood.
- Two iron and oak wheels of candles hang down the middle. Candles have burnt down into pools of wax on the floor, the casks and the shelves.
- Wet flagstones mirror a bank of light in the arch at the far end. Three holes in the crown let in the night.
- `asset-library/alternatives/blackthorn-cellar.ts` holds the look, the finishes and the lamps. `packages/stage/src/builders/blackthorn-cellar.ts` holds the shapes.
- Marks, cameras, solids and the plan match the set. `asset-library/blackthorn-cellar.test.ts` checks this.

## Scores

Scored against the adventure's own painting of the cellar. A fresh judge each round. The painting is from another spot than the party's camera, and the judges were told so.

| Shot | Round 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| The cellar | 5.7 | 7.2 | not scored | not scored |
| The party | 5.5 | 7.1 | not scored | not scored |

- Round 2 beat round 1 in both blind pairs. Rounds 3 and 4 lost both, mainly for greener stone and cleaner hoops, so judging stopped and round 2's build was put back.
- Every key feature passed in the wide view. The party's view failed one, pools of candlelight against deep cool shadow.
- The preservation check failed in round 2. The floor's glare washed over people in front of it, the wax was salmon pink and one niche had gone nearly black.
- After the last score the glare was cut by a fifth, the wax was made a yellower amber and the two torches by the door were turned to face the cellar. None of that was scored.
- Blind against the version the game plays, the finished build won both shots, as the closer match to the painting and as the better finished place.

## Cost

`scripts/stage-verify.ts`, every camera with the cast. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles |
|---|---|---|---|
| Balanced | 48.0 fps, the party | 116 | 1.78M |
| High | 36.2 fps, the party | 121 | 1.78M |

Light on every speaker is 68 or more.

## Remaining flaws

- The whole cellar is one warm brown. The painting sets hot gold beside slate blue and near black.
- The arch at the far end is a plain round niche. The painting has a second arch and a crowd of kegs, bottles and candles.
- The bottles repeat a few shapes and have little sparkle.
- The pier at the left of the wide view is a pale, over-lit block.
- The hanging urns are smooth and plain.
- The holes in the crown are small and hard edged, and look cut out.
