# Opus 5.6's Blackthorn grounds

2026-12-25. A fresh build of the mansion's court, garden and lawns. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A great stone house with pilasters, carved ledges and tall lit windows. Round towers with bells, spires and domes stand behind it, under snow.
- One set holds three hours. The ball is at a hazy gold dusk. The chase is on a blue night under a great moon. The hunt is in green mist.
- The court has iron gates full of scrolls, stone piers, red shields, amber lamps and wet paving that mirrors the windows.
- The garden has clipped hedges and yews with small leaves, roses, an iron arbour, and a balcony with a carved rail.
- `asset-library/alternatives/blackthorn-court.ts` holds the look, the skies, the finishes and the lamps. `packages/stage/src/builders/blackthorn-court.ts` holds the shapes. `scripts/stage-textures-blackthorn.mjs` makes the textures.
- Marks, cameras, solids and the plan match the set. `asset-library/blackthorn-court.test.ts` checks this.

## Scores

Scored against the adventure's own paintings. A fresh judge each round. All three paintings are portraits, with the place behind a person, and the judges were told so.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| The house, from the gates | 6.3 | 7.4 | not scored | not scored | 7.7 |
| The garden, in the chase | 5.8 | 6.6 | not scored | not scored | 7.3 |
| Astrid, in the hunt | 4.9 | 6.5 | not scored | 7.5 | 7.5 |

- From round 2 each frame met the best one before it in a blind pair, and frames that lost were not scored. The house and the garden lost rounds 3 and 4, for heavier snow, an orange sky and pale, slab-like hedges.
- Round 5 went back to round 2's snow, sky and moon, kept the new shapes and gave the hedges their own dull leaf. It won all three blind pairs.
- No shot reached 8. Five rounds is the limit, so scoring stopped there.
- One key feature still fails: the amber sky over the house turns grey on the right, and the far spires are too crisp.
- The last preservation check passed the hunt. It failed the house and the garden, because different ground floor windows are lit now. Which ones are lit is drawn at random, and new parts moved the draw. The judge had not been told.
- Blind against the version the game plays, the finished build won all three shots, as the closer match to the paintings and as the better finished game.

## Cost

`scripts/stage-verify.ts`, every camera with the cast. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles |
|---|---|---|---|
| Balanced | 23.6 fps, the balcony at the ball | 194 | 2.17M |
| High | 22.7 fps, the grate at the ball | 228 | 2.43M |

Light on every speaker is 54 or more.

## Remaining flaws

- The sky over the house is a dull brown on the left and grey on the right. It needs a bright amber horizon and haze over the towers.
- The arched windows and lamps of the house burn nearly white.
- The hedges and clipped balls are lumpy, with straight sides and bare soil inside. They need rounder shapes and leaves that break the edge.
- The paving's relief looks like crumpled foil close to, with even black joints. It needs moss, chips and puddles.
- Snow on the roofs lies in flat patches with hard edges.
- The iron arbour is smooth tube, with leaves that float off the vine. There is no carved stone pier close by, as in the painting of the hunt.
- The right wing in the hunt is pale and evenly lit, so its outline is lost in the mist.
- A flat dark slab shows above the garden wall on the right.
- From the balcony the ground past the wall is an empty blue.
