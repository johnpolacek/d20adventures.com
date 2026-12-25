# Opus 5.6's Blackthorn study

2026-12-25. A fresh build of Lord Thaddeus's private chambers. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- A panelled mahogany room with carved pilasters, a deep gilt frieze and a coffered ceiling. A crystal lamp hangs over the desk.
- The desk stands on fluted columns under a polished top, with the house's winged crest on its front. A buttoned leather chair of state waits behind it, under a great gilt-framed painting.
- Cold daylight comes through two leaded windows between charcoal curtains. It falls down a blue Persian carpet and the oak floor, broken by bare branches outside.
- A wall of old books, a glass cabinet of blades and jewels, a tapestry, a hearth and a globe stand round the sides.
- `asset-library/alternatives/blackthorn-study.ts` holds the look, the finishes and the lamps. `packages/stage/src/builders/blackthorn-study.ts` holds the shapes. The books are the ones made for the Old Grand Library. `scripts/stage-textures-blackthorn.mjs` makes the textures.
- Marks, cameras, solids and the plan match the set. `asset-library/blackthorn-study.test.ts` checks this.

## Scores

Scored against the adventure's own painting of the room. A fresh judge each round. The painting is from another spot than either camera, and the judges were told so.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| The study | 6.8 | 6.9 | 7.2 | not scored | 7.7 |
| The desk | 5.9 | 6.7 | 6.8 | not scored | 7.5 |

- Rounds 2 and 3 beat the frame before them in both blind pairs. Round 4 won the desk and lost the wide view, for a cold hard slab of light on the floor. Round 5 put the old light back and beat round 3 on both.
- Neither shot reached 8. Five rounds is the limit, so scoring stopped there.
- The preservation check passed in round 3. It failed in round 2 for changes the judge had not been told of. It failed in round 5 because one candle's flame was lost in its own glow.
- After the last score that glow was cut, the floor was made less shiny under the daylight and the haze at the windows was thinned. None of that was scored.
- Blind against the version the game plays, the finished build won both shots, as the closer match to the painting and as the better finished room.

## Cost

`scripts/stage-verify.ts`, every camera with the cast. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles |
|---|---|---|---|
| Balanced | 56.2 fps, the desk | 94 | 0.65M |
| High | 42.6 fps, the study | 99 | 0.65M |

Light on every speaker is 81 or more.

## Remaining flaws

- The crest on the desk is two wings round a thin stem. It needs a solid shield in the middle.
- The two inner columns of the desk stand a little proud of the top they should carry.
- The walls are lit too evenly. The painting has near black wood with hot pools round the candles.
- The painting on the right hangs over a panel that shows above and below its frame.
- The gilt fretwork on the bookcase doors and cabinet top looks flat and orange.
- The scrolls on the desk are plain tubes.
- The daylight on the floor at the right is a milky patch with little shape. The last blind judge named it the worst flaw.
