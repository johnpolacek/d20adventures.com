# Opus 5.6's Valkarr Forest Trail

2026-12-22. A try at the Midnight Summons forest, in the Asset Library beside Astra 6.3's, which the game still plays.

John compared the two on 2026-12-22 and kept Astra's in the game. This one stays in the library as a comparison.

## What it is

- `asset-library/alternatives/wild-wood.ts` holds the look and dresses the set. The shapes are in `packages/stage/src/builders/wild.ts`.
- Straight old trunks, low mist, sedge, fern and moss, nearly black far off, with no beams of moonlight. It was built toward `public/stage-lab/dream-trail-target-standoff.png` and `dream-trail-target-beast.png`.
- Marks, cameras, footprints and the branches that fire can catch match the set. `asset-library/wild-wood.test.ts` checks this.

## Blind judging

Seven matched frames, names hidden and letters shuffled, a fresh Claude judge each round. Opus won four of seven in round one. After its floor was reworked and its mist darkened it won six of seven, scored below. The poles were spaced out and the sedge thinned a little after round two, and those frames were not judged again.

| Shot | Opus 5.6 | Astra 6.3 |
|---|---|---|
| Standoff | 60 | 52 |
| Beast | 64 | 50 |
| Oak | 60 | 42 |
| Walking | 56 | 54 |
| Trail | 56 | 60 |
| Rescue | 67 | 45 |
| Druid | 58 | 54 |

In round one Astra won walking (60 to 52), the trail (66 to 57) and the druid (57 to 54). Walking and the druid are still close enough to be a judge's noise.

## Cost

`scripts/stage-verify.ts` passes every camera of all four stagings at Balanced and High. The heaviest is 2.48M triangles and 84 calls. The slowest was 26 fps, at High.

## Remaining flaws

- Fern fronds are flat close up.
- The great oak's bark shows rings and repeated knots, and its roots are small.
- The trail gets lost on the long view, where Astra's path and undergrowth are better.
- Ground patches change abruptly in places.
