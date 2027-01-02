# Opus 5.6's Valkarr Riverside

2027-01-01. A new last scene for Covert Cargo: the forest of The Midnight Summons by the river at first light. John put it in the game the same night, in place of `realm-of-myr/old-forest-path`, which stays in the Asset Library.

John chose the place and the light from paintings. He did not want the Midnight Summons path itself, since this is another part of the forest.

## What it is

- [In the Asset Library](/settings/realm-of-myr/assets?env=valkarr-riverside&view=stage&scene=covert-cargo/the-end) and at `/dev/stage?staging=covert-cargo/the-end&look=play`.
- `asset-library/alternatives/valkarr-riverside.ts` holds the layout, the materials and the look. `scripts/stage-sets/valkarr-riverside.ts` writes the set from the same layout. The shapes are in `packages/stage/src/builders/riverwood.ts`.
- It shares no geometry with the old path. The great oaks are grown with the limbs of the temple oaks.
- Every tree, the moss, the fallen logs and the undergrowth are built new. The leaves are oak, as in The Midnight Summons.
- The targets are `public/stage-lab/valkarr-riverside-opus-5.6-target-onward.png` and `-target-river.png`. Both have the three heroes in them, as the judged frames do.

## Scores

Five rounds, each frame scored blind against its target by a fresh Claude judge. The bar is 8.

| Shot | Round 0 | Round 1 | Round 2 | Round 3 | Round 4 | Round 5, kept |
|---|---:|---:|---:|---:|---:|---:|
| Into the forest | 5.0 | 5.4 | 6.2 | 6.1 | 6.0 | 6.4 |
| Back to the river | 4.9 | 5.8 | 5.9 | 5.9 | 6.4 | 6.1 |

Every round beat the one before it side by side. No view reached 8.

Two critical features fail in each view. Into the forest, the great oak's roots and the relief of the moss. Back to the river, the great oak's roots and the far bank with its water.

## In the game

The scene opens on the view into the forest. As the story says their tracks vanish into the moss, the three stroll in under the trees, and the camera holds its ground behind them. Walks that start together now hold the camera still (`strollTogether` in `apps/desktop/src/stage-choreographer.ts`). Before, each walker pulled it along, and it passed them and ended against an oak.

## Against the ending it replaced

A fresh judge, with the two builds unnamed and shuffled, chose this one on all three questions: which is the same forest as The Midnight Summons, which reads as dawn, and which is better finished.

## Cost

`scripts/stage-verify.ts --look=play --motion` passes all six cameras on Balanced and High.

| Tier | Slowest shot | Most draw calls | Most triangles | Darkest hero |
|---|---:|---:|---:|---:|
| Balanced | 49.8 fps | 137 | 2.03M | 65 |
| High | 34.4 fps | 142 | 2.03M | 68 |

The limits are 12 fps, 300 calls, 2.5M triangles and a light of 45. At first High drew 3.0M, because three heroes at full detail are drawn again in the shadow map whenever they move. The look is `lean`, which stands them at `lod1` as Balanced does. The judged frames had them at `lod0`. Side by side the close-ups look the same.

That leaves about 450,000 triangles for the roots and the far bank.

## Remaining flaws

- The great oak's root flare reads as one mossy ramp. It needs separate rounded roots with dark gaps between them.
- The moss is flatter than the painting, close to the eye most of all.
- The far bank is pale and flat, without crowns of its own.
- The river turns from a grey plate to a pink patch with little between.
- The light on the ground and the heroes is even. The pink sky gives them no warm edge.
- It is more open than the Midnight Summons forest.

## Load time, still open

Measured on 2 January 2027 with `pnpm perf scenes covert-cargo/the-end`: a 6.0 second wait, 4.27 of them with the window
stopped. The old ending took 1.2 and 0.38. The baseline is not saved, since this is not meant to stay.

Nearly all of it is the set being built, about 4.8 seconds in Node. Done since, and not yet measured in Chrome:

- `netOf` in `temple-oaks.ts` asks only the limbs near a point. Every vertex is the same. The Forgotten Temple's oak went
  from 3.1 to 1.4 seconds.
- `riverFloor` takes its moss stems from the floor already worked out, 1.0 to 0.6 seconds. This moves stems and normals very
  slightly, and has not been looked at.

Left: the great oak (1.5 seconds), the 58 small ones (0.5), and the five other forms (0.9). The forms can be grown before the
stage is made, one to a frame, so the window never stops for long.
