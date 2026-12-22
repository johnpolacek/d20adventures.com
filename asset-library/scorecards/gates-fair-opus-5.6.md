# Opus 5.6's Gates of Kordavos and Clan Conflict

2026-12-21. Built so that both sides of the South Gate match Opus 5.6's [Harvest Square](harvest-fair-opus-5.6.md). John made all three the game's default the same evening. Fable 5.2's Gates and Astra 6.3's square stay in the Asset Library beside them.

## What it is

- `asset-library/alternatives/harvest-fair-look.ts` holds the three looks. The clan conflict is the finished square with its own crowd, cast and cameras.
- `gates-fair.ts` dresses the Gates and `harvest-fair.ts` the square. Both start from the layout of the builds before them (`GATE_AND_SQUARE` in `looks.ts`), so a change to the gate, its people or its cameras goes there.
- The gate's stone, brick, oak and ground are finished in `harvest-fair-surfaces.ts` and shared, so the wall is the same wall from the road and from the square.
- Behind the doors stands this build's own square, made plainer, with the Church of Valkara over it.
- Grown oaks and ashes stand on the set's own trunks.

## What was kept

- John's rulings of 2026-12-09 in `plans/kordavos-gate-to-square.md`: rolling doors with a 4 m gap, the raised portcullis, pedlars' pitches, one long line, sandy ground, green country, no houses outside.
- Marks, cameras, shots, crowd and every solid outside the wall match the builds before. `asset-library/harvest-fair.test.ts` checks this.
- The 16 old paintings of the Gates show ropes, an open gate and houses outside. They were used for stone colour and light only.

## Not scored

No blind judging was run on these two. They have no current paintings to be judged against. Compare them by eye in the library.

## Cost

High tier at dpr 1.125 with motion on. The two builds were timed in turn, and each row is the best of its runs, since other work shared the Mac.

| Shot | Opus 5.6 | The build before |
|---|---|---|
| Gates, gate | 40 fps, 231 calls, 2.24M | 49 fps, 200 calls, 1.68M |
| Gates, queue | 46 fps, 221 calls, 2.15M | 51 fps, 195 calls, 1.59M |
| Gates, checkpoint | 40 fps, 194 calls, 1.88M | 36 fps, 169 calls, 1.39M |
| Clan conflict, standoff | 37 fps, 185 calls, 0.86M | 61 fps |

`scripts/stage-verify.ts` passes every camera of both at a 12 fps floor. On a busy Mac the slowest were 15.0 fps at the Gates and 15.4 in the clan conflict.

The first pass ran at half this speed. Its ground and stone read the photographs with `textureGrad`, which this Mac's graphics chip does slowly, and `camp-earth` drew the ground twice.

## After the first build

- John did not like the shafts of light over the gate. They were the top row of clouds in `fair-sky.webp`, which stops 45 degrees up, smeared over the rest of the sky. The clouds now thin out below that edge.
- The Gates' dust is gone, as the square's is. It showed as stars by day.
- The blur behind whoever the camera looks at is back, at 60% of the usual width (`dofReach`), since John found the full width a little too much. It had been turned off while the square was matched to its paintings. Every quality setting has it here, by John's choice on 2026-12-21. It costs 1 to 2 ms a frame on High at the Gates. On this Mac it made no difference on Balanced and at most 1.3 ms on Mobile. No phone has been timed.
- On Balanced, as the game opens these scenes, every camera of all four stagings passes. The slowest is 44 fps.

## Remaining flaws

- Oak crowns are thin, and the far woods fade to a pale grey-green.
- Pedlars' cloth reads as planks from the ramparts.
- Masonry looks busy from a distance, with strong light and dark blocks.
- The gate wall in shade, seen from the square, is still browner than the sunlit side.
