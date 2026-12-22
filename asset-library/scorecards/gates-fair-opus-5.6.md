# Opus 5.6's Gates of Kordavos and Clan Conflict

2026-12-21. Built so that both sides of the South Gate match Opus 5.6's [Harvest Square](harvest-fair-opus-5.6.md). All three stand in the Asset Library as alternatives. None is the game's default.

## What it is

- `asset-library/alternatives/gates-fair.ts` dresses the Gates. `HARVEST_FAIR_CONFLICT` in `harvest-fair.ts` is the finished square with the clan conflict's own crowd, cast and cameras.
- The gate's stone, brick, oak and ground are finished in `harvest-fair-surfaces.ts` and shared, so the wall is the same wall from the road and from the square.
- Behind the doors stands this build's own square, made plainer, with the Church of Valkara over it.
- Grown oaks and ashes stand on the set's own trunks.

## What was kept

- John's rulings of 2026-12-09 in `plans/kordavos-gate-to-square.md`: rolling doors with a 4 m gap, the raised portcullis, pedlars' pitches, one long line, sandy ground, green country, no houses outside.
- Marks, cameras, shots, crowd and every solid outside the wall match the played set. `asset-library/harvest-fair.test.ts` checks this.
- The 16 old paintings of the Gates show ropes, an open gate and houses outside. They were used for stone colour and light only.

## Not scored

No blind judging was run on these two. They have no current paintings to be judged against. Compare them by eye in the library.

## Cost

High tier at dpr 1.125 with motion on. The two builds were timed in turn, and each row is the best of its runs, since other work shared the Mac.

| Shot | Opus 5.6 | Played now |
|---|---|---|
| Gates, gate | 40 fps, 231 calls, 2.24M | 49 fps, 200 calls, 1.68M |
| Gates, queue | 46 fps, 221 calls, 2.15M | 51 fps, 195 calls, 1.59M |
| Gates, checkpoint | 40 fps, 194 calls, 1.88M | 36 fps, 169 calls, 1.39M |
| Clan conflict, standoff | 37 fps, 185 calls, 0.86M | 61 fps |

`scripts/stage-verify.ts` passes every camera of both at a 12 fps floor. On a busy Mac the slowest were 15.0 fps at the Gates and 15.4 in the clan conflict.

The first pass ran at half this speed. Its ground and stone read the photographs with `textureGrad`, which this Mac's graphics chip does slowly, and `camp-earth` drew the ground twice.

## Remaining flaws

- Oak crowns are thin, and the far woods fade to a pale grey-green.
- Pedlars' cloth reads as planks from the ramparts.
- Masonry looks busy from a distance, with strong light and dark blocks.
- The gate wall in shade, seen from the square, is still browner than the sunlit side.
