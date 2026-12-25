# Opus 5.6's Silver Serpent Tavern

2026-12-24. A fresh build of the sailors’ tavern on the Kordavos quays, at night with a full house. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A tavern made from a broken-up ship. Hull planks line the walls, and hewn posts with curved knees hold up her beams.
- A silver serpent, coiled and scaled, hangs on red planks over the bar. A carved sea map fills the wall across from it.
- The great arch opens on the quay. Moonlight and mist come in past masts, rigging and a sling of casks, and lie on the wet boards.
- Forty-four people fill it, at square, solid tables, along the bar and on their feet. Three are out on the quay.
- `asset-library/alternatives/serpent-tavern.ts` holds the look, the materials, the lights, the layout and who is in. The patrons are seated by the Dragonbone Inn's `wyrm-company.ts`.
- `packages/stage/src/builders/serpenthall.ts` holds the walls, floor, posts and arch. `serpenthall-fittings.ts` beside it holds the bar, the serpent, the lamps and what is on the tables.
- `scripts/stage-textures-serpent.mjs` makes the textures.
- Marks, cameras, solids and the plan match the version in play. `asset-library/serpent-tavern.test.ts` checks this.

## Scores

Scored against paintings of the hall and the bar. They were painted over the version in play, with fewer people. A fresh judge each round. The bar to pass is 8 on both shots with every critical feature passing.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Hall | 6.9 | 7.8 | 8.1 | 8.1 | 7.7 |
| Bar | 6.3 | 7.1 | 7.6 | 8.0 | 7.4 |

- Round 4 passed the bar with every critical feature. It failed preservation on a patch of hard glitter on the floor.
- Round 5 cured the glitter and passed preservation. Blind, it beat round 4 in the hall and tied at the bar.
- Its judge was stricter with nearly the same frames, and failed the near table for its candlelight. So the finished build sits around the bar, not clear of it.
- Rounds 1 to 4 each beat the best before them on both shots. Preservation failed in rounds 1, 3 and 4.
- After round 5 it was trimmed to fit the draw-call budget. The builder compared the frames. They were not scored again.

Blind against the version the game plays:

| Shot | Closer to the painting | The better game |
|---|---|---|
| Hall | Opus 5.6 | Opus 5.6 |
| Bar | The version in play | Opus 5.6 |

The final judge's worst flaw here was that it leaves the painting's design, with curved knees and a whole coiled serpent for straight braces and a plain tail.

## Cost

`scripts/stage-verify.ts`, every camera, with the cast and motion. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles | Lowest light |
|---|---|---|---|---|
| Balanced | 42.5 fps, hall | 282, hall | 2.02M | 86 |
| High | 20.8 fps, hall | 288, hall | 2.05M | 86 |

- The door view dipped to 2.7 and 5.3 fps in two of four Balanced runs, while other work loaded the Mac. It ran at 52 and 58 in the others, the last of them the run above. The cause was not found.
- The hall was at 359 calls before the trim. `shadeNear` in the look keeps people out of the moon's and the near candle wheel's shadow maps where that light does not reach them. The quay outside uses fewer materials.

## Remaining flaws

- The near table's candlelight is broad. It wants one tight pool and long shadows from the mugs.
- The foam in the mugs people hold glows white by a candle. It is painted in `wyrm-company.ts`, which the Dragonbone Inn shares.
- The loaves are smooth. They need a scored, floury crust.
- The moonlight lies on the floor as one broad wedge. The rigging's shadows in it are faint.
- The curved knees are heavier than the painting's straight braces.
- The lantern panes are even and cream, with little falloff.
