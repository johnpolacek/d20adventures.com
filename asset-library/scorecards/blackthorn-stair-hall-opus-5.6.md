# Opus 5.6's Blackthorn stair hall

2026-12-25. A fresh build of the great stair behind the ball. It stands beside the current version in the Asset Library. The game still plays the current one until John picks.

## What it is

- Two marble flights climb from a black mirror of a floor to a gallery under a tall moonlit window. Balustraded galleries run down both sides, with arches, fluted pilasters and candles below them.
- The light is cold and falls from the window and from high over the doors. Every warm thing in the room is a candle or something a candle touches.
- The flights keep the set's own steps, so a hero's feet fall where the plan says.
- `asset-library/alternatives/blackthorn-house.ts` holds the look, the finishes and the lamps, for this room and the corridor. `packages/stage/src/builders/blackthorn-house.ts` holds the shapes. Both build on `blackthorn-kit.ts` from the ballroom.
- Marks, cameras, solids and the plan match the set. `asset-library/blackthorn-house.test.ts` checks this.

## Scores

Scored against the adventure's own painting of the hall. A fresh judge each round. The painting has one stair where the plan has two, and the judges were told so.

| Shot | Round 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Hall | 5.7 | 6.6 | 7.0 | 7.2 | 7.4 |

- The hall beat its own earlier frame in every blind pair, rounds 2 to 5.
- It never reached 8. Five rounds is the limit, so scoring stopped there.
- The preservation check passed in rounds 2 and 3. It failed in round 4 for pale slabs mirrored in the floor, since mended, and in round 5 because the far door had been restyled and the judge had not been told.
- After the last score the floor was polished a little more, the crystal darkened and the candle flames brightened. The change is hard to see, and it was not scored.
- Blind against the version the game plays, the finished build won both the hall and the gallery, as the closer match to the painting and as the better finished place.

## Cost

`scripts/stage-verify.ts`, every camera of the scene with the cast. Other work shared the Mac.

| Tier | Slowest | Most calls | Most triangles |
|---|---|---|---|
| Balanced | 59.8 fps, the way down | 100 | 1.15M |
| High | 42.6 fps, the hall | 105 | 1.15M |

Light on every speaker is 47 or more.

## Remaining flaws

- The candles mirrored in the floor are soft orange blobs. They need long, sharp streaks broken by the marble's veins.
- The stair carpet is plain, with no worn edge or pattern to be seen from the doors.
- The balusters and the big posts are turned but not carved.
- The rows of dentils under the cornices look flat, and the trim round the arches is too smooth and coppery.
- Every candle has the same round halo.
- From the gallery the shafts of moonlight fan up and to the right in hard streaks.
- Two side stairs climb round a door, where the painting has one grand flight. That is the plan's shape, and it was kept.
